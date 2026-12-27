# Run a command that can reach only the named files and folders:
#
#   python3 -I landlock.py [--read PATH]... [--write PATH]... [--device PATH]... -- COMMAND [ARGUMENT]...
#
# With Landlock, a part of Linux, a process gives up rights for itself and
# all its children. It needs no privileges and no namespaces. When anything
# about that fails, this ends with 125 and starts nothing.
#
# This process stays, confined as well, as the parent of all the command
# starts. It ends them when the command ends, or when it is told to stop,
# also those that moved to a process group of their own.

import ctypes
import os
import signal
import struct
import sys
import time

FAILED = 125
STOP_SECONDS = 2.0  # The harness kills the whole group 3 seconds after it asked.

# The same numbers on every architecture.
CREATE_RULESET, ADD_RULE, RESTRICT_SELF = 444, 445, 446
VERSION_FLAG = 1
RULE_PATH_BENEATH = 1

PR_SET_PDEATHSIG = 1
PR_SET_CHILD_SUBREAPER = 36
PR_SET_NO_NEW_PRIVS = 38

EXECUTE, WRITE_FILE, READ_FILE, READ_DIR = 1 << 0, 1 << 1, 1 << 2, 1 << 3
MAKE_CHAR, MAKE_BLOCK = 1 << 6, 1 << 11
TRUNCATE, IOCTL_DEV = 1 << 14, 1 << 15
# What each version of Landlock knows: all bits below this one.
KNOWN = {1: 13, 2: 14, 3: 15, 4: 15, 5: 16}
# Signals and abstract sockets to processes outside, from version 6.
SCOPES = 0b11

READ = EXECUTE | READ_FILE | READ_DIR
# What a rule for a file, and not a folder, can hold.
FOR_FILES = EXECUTE | WRITE_FILE | READ_FILE | TRUNCATE | IOCTL_DEV

libc = ctypes.CDLL(None, use_errno=True)
libc.syscall.restype = ctypes.c_long


def checked(what, result):
    if result < 0:
        raise OSError(ctypes.get_errno(), "%s: %s" % (what, os.strerror(ctypes.get_errno())))
    return result


def syscall(what, number, *arguments):
    return checked(what, libc.syscall(ctypes.c_long(number), *arguments))


def prctl(option, value):
    checked("prctl %d" % option, libc.prctl(option, ctypes.c_ulong(value), ctypes.c_ulong(0), ctypes.c_ulong(0), ctypes.c_ulong(0)))


def confine(allowed):
    """Take away every right on files, except what `allowed` lists: (path, rights)."""
    try:
        version = syscall("version", CREATE_RULESET, None, ctypes.c_size_t(0), ctypes.c_uint32(VERSION_FLAG))
    except OSError as error:
        raise OSError(error.errno, "this kernel has no Landlock, or it is turned off (%s)" % error.strerror)
    if version < 1:
        raise OSError(0, "Landlock reports version %d" % version)
    handled = (1 << KNOWN[min(version, max(KNOWN))]) - 1

    # Access to files, access to the network (left alone), scopes.
    fields = [handled]
    if version >= 4:
        fields.append(0)
    if version >= 6:
        fields.append(SCOPES)
    attributes = struct.pack("=%dQ" % len(fields), *fields)

    prctl(PR_SET_NO_NEW_PRIVS, 1)
    ruleset = syscall("create ruleset", CREATE_RULESET, attributes, ctypes.c_size_t(len(attributes)), ctypes.c_uint32(0))
    for path, rights in allowed:
        beneath = os.open(path, os.O_PATH | os.O_CLOEXEC)
        if not os.path.isdir(path):
            rights &= FOR_FILES
        rule = struct.pack("=Qi", rights & handled, beneath)
        syscall("rule for " + path, ADD_RULE, ctypes.c_int(ruleset), ctypes.c_int(RULE_PATH_BENEATH), rule, ctypes.c_uint32(0))
        os.close(beneath)
    syscall("restrict", RESTRICT_SELF, ctypes.c_int(ruleset), ctypes.c_uint32(0))
    os.close(ruleset)


def parse(arguments):
    everything = (1 << KNOWN[max(KNOWN)]) - 1
    rights = {
        "--read": READ,
        "--write": everything & ~(MAKE_CHAR | MAKE_BLOCK | IOCTL_DEV),
        "--device": READ_FILE | WRITE_FILE | TRUNCATE | IOCTL_DEV,
    }
    allowed = []
    while arguments and arguments[0] != "--":
        if arguments[0] not in rights or len(arguments) < 2:
            raise ValueError("unexpected argument %s" % arguments[0])
        allowed.append((arguments[1], rights[arguments[0]]))
        arguments = arguments[2:]
    if len(arguments) < 2:
        raise ValueError("no command")
    return allowed, arguments[1:]


def children(first):
    """
    The running children of this process with an id from `first` on. Orphans
    become its children too. Ids are given out in order, so the newest one is
    the end of the search, and only a child of this process answers to
    waitpid: nothing else can be hit, and /proc is not needed.
    """
    newest = os.fork()
    if newest == 0:
        os._exit(0)
    os.waitpid(newest, 0)
    # After the highest id the kernel begins again at the low ones.
    ids = [range(first, newest)] if newest > first else [range(first, 1 << 22), range(2, newest)]
    for some in ids:
        for pid in some:
            try:
                if os.waitpid(pid, os.WNOHANG)[0] == 0:
                    yield pid
            except ChildProcessError:
                pass


def end_children(first):
    while True:
        for pid in children(first):
            os.kill(pid, signal.SIGKILL)
        # What a killed process had started is a child of this one now.
        try:
            while os.waitpid(-1, os.WNOHANG)[0] != 0:
                pass
        except ChildProcessError:
            return
        time.sleep(0.01)


def run(command):
    """Run the command, end all it started, and return its exit status."""
    prctl(PR_SET_CHILD_SUBREAPER, 1)
    # When the harness itself is killed, this is told to stop.
    prctl(PR_SET_PDEATHSIG, signal.SIGTERM)
    stops = {signal.SIGTERM, signal.SIGINT, signal.SIGHUP}
    watched = stops | {signal.SIGCHLD}
    signal.pthread_sigmask(signal.SIG_BLOCK, watched)

    main = os.fork()
    if main == 0:
        try:
            prctl(PR_SET_PDEATHSIG, signal.SIGKILL)
            # Python ignores these two, and a command would inherit that.
            signal.signal(signal.SIGPIPE, signal.SIG_DFL)
            signal.signal(signal.SIGXFSZ, signal.SIG_DFL)
            signal.pthread_sigmask(signal.SIG_UNBLOCK, watched)
            os.closerange(3, 1024)
            os.execvp(command[0], command)
        except OSError as error:
            sys.stderr.write("landlock: %s: %s\n" % (command[0], error.strerror))
            sys.stderr.flush()
        os._exit(127)

    kill_at = None
    while True:
        got = signal.sigtimedwait(watched, 0.2)
        ended, status = os.waitpid(main, os.WNOHANG)
        if ended:
            break
        if got and got.si_signo in stops and kill_at is None:
            os.kill(main, signal.SIGTERM)
            kill_at = time.monotonic() + STOP_SECONDS
        if kill_at is not None and time.monotonic() > kill_at:
            os.kill(main, signal.SIGKILL)
    end_children(main)
    code = os.waitstatus_to_exitcode(status)
    return code if code >= 0 else 128 - code


if __name__ == "__main__":
    try:
        allowed, command = parse(sys.argv[1:])
        confine(allowed)
    except (OSError, ValueError) as error:
        # Paths and reasons only. The command can hold anything.
        sys.stderr.write("landlock: %s\n" % error)
        sys.exit(FAILED)
    sys.exit(run(command))
