# Run a command that can reach only the named files and folders:
#
#   python3 -I landlock.py [--read PATH]... [--write PATH]... [--device PATH]... -- COMMAND [ARGUMENT]...
#
# With Landlock, a part of Linux, a process gives up rights for itself and
# all its children. It needs no privileges and no namespaces. When anything
# about that fails, this ends with 125 and starts nothing.
#
# Landlock keeps signals inside only from its version 6, so the command also
# gets a seccomp filter. System calls that signal, limit or slow down another
# process wait until this process has said whether that one is inside.
#
# This process stays, confined as well, as the parent of all the command
# starts. It ends them when the command ends, or when it is told to stop,
# also those that moved to a process group of their own.

import ctypes
import errno
import fcntl
import os
import select
import signal
import socket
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
PR_SET_DUMPABLE = 4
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


# ---------------------------------------------------- processes outside

ALLOW, ASK, NO_SUCH_CALL, REFUSE = 0x7FFF0000, 0x7FC00000, 0x50000 | errno.ENOSYS, 0x50000 | errno.EPERM
SET_MODE_FILTER = 1
NEW_LISTENER, WAIT_KILLABLE = 1 << 3, 1 << 5
RECEIVE, SEND = 0xC0502100, 0xC0182101  # What to ask of the listener, with ioctl.
CONTINUE = 1
MINUS_ONE = 0xFFFFFFFF
F_SETOWN, F_SETOWN_EX, FIOSETOWN, SIOCSPGRP = 8, 15, 0x8901, 0x8902

# What to do about a system call: an argument, what to do for some of its
# values, and what to do for all others.
ALWAYS_ASK = (0, {}, ASK)
FOR_OTHERS = (0, {0: ALLOW}, ASK)  # 0 is the caller itself.
CALLS = {
    # 0 is the caller's own group, and this process is not in it.
    "kill": (0, {0: ALLOW, MINUS_ONE: REFUSE}, ASK),
    "tkill": ALWAYS_ASK,
    "tgkill": ALWAYS_ASK,
    "rt_sigqueueinfo": ALWAYS_ASK,
    "rt_tgsigqueueinfo": ALWAYS_ASK,
    "pidfd_open": ALWAYS_ASK,
    # It also takes a folder of /proc, and what a file number stands for can
    # change after the question. Programs use kill where it does not exist.
    "pidfd_send_signal": (0, {}, NO_SUCH_CALL),
    # The kernel signals the owner of a file, with any signal. An owner that
    # is in memory, and not in an argument, could change after the question.
    "fcntl": (1, {F_SETOWN: ASK, F_SETOWN_EX: REFUSE}, ALLOW),
    "ioctl": (1, {FIOSETOWN: REFUSE, SIOCSPGRP: REFUSE}, ALLOW),
    # A limit of no processor time ends a process too.
    "prlimit64": FOR_OTHERS,
    "setpriority": ALWAYS_ASK,
    "ioprio_set": ALWAYS_ASK,
    "sched_setparam": FOR_OTHERS,
    "sched_setscheduler": FOR_OTHERS,
    "sched_setaffinity": FOR_OTHERS,
    "sched_setattr": FOR_OTHERS,
}
# For each machine: its name for seccomp, and its numbers of the calls above
# in their order, then of these two.
MORE = ["seccomp", "get_robust_list"]
MACHINES = {
    "x86_64": (0xC000003E, [62, 200, 234, 129, 297, 434, 424, 72, 16, 302, 141, 251, 142, 144, 203, 314, 317, 274]),
    "aarch64": (0xC00000B7, [129, 130, 131, 138, 240, 434, 424, 25, 29, 261, 140, 30, 118, 119, 122, 274, 277, 100]),
}


def this_machine():
    """The machine's name for seccomp, and its numbers by the names of the calls."""
    machine = os.uname().machine
    if machine not in MACHINES or sys.byteorder != "little" or struct.calcsize("P") != 8:
        raise ValueError("signals cannot be kept inside on this machine (%s)" % machine)
    architecture, numbers = MACHINES[machine]
    return architecture, dict(zip([*CALLS, *MORE], numbers))


def filter_steps(architecture, numbers):
    """The filter. Of an argument it reads the lower half: the kernel reads no more of an id or an option."""
    def step(code, value, yes=0, no=0):
        return struct.pack("=HBBI", code, yes, no, value)

    def load(offset):
        return step(0x20, offset)

    def argument(index):
        return load(16 + 8 * index)

    def answer(action):
        return step(0x06, action)

    def when_equal(value, steps):
        return step(0x15, value, 0, len(steps) // 8) + steps

    # Calls for another machine, such as those of 32 bits, have other numbers.
    # From 0x40000000 on are those of x32.
    steps = load(4) + step(0x15, architecture, 1, 0) + answer(NO_SUCH_CALL)
    steps += load(0) + step(0x35, 0x40000000, 0, 1) + answer(NO_SUCH_CALL)
    for name, (index, special, otherwise) in CALLS.items():
        cases = b"".join(when_equal(value, answer(action)) for value, action in special.items())
        steps += when_equal(numbers[name], argument(index) + cases + answer(otherwise))
    # A listener of its own could answer in place of this one.
    listener = step(0x45, NEW_LISTENER, 0, 1) + answer(REFUSE) + answer(ALLOW)
    steps += when_equal(numbers["seccomp"], argument(1) + listener)
    return steps + answer(ALLOW)


def set_filter(architecture, numbers):
    """Filter the system calls of this process and its children. Returns the file on which the questions arrive."""
    steps = filter_steps(architecture, numbers)
    memory = ctypes.create_string_buffer(steps, len(steps))
    described = struct.pack("HP", len(steps) // 8, ctypes.addressof(memory))

    def attempt(flags):
        return syscall("filter", numbers["seccomp"], ctypes.c_uint(SET_MODE_FILTER), ctypes.c_uint(flags), described)

    try:
        return attempt(NEW_LISTENER | WAIT_KILLABLE)
    except OSError as error:
        if error.errno != errno.EINVAL:
            raise
        # Before Linux 5.19. There, a signal can interrupt the wait for an answer.
        return attempt(NEW_LISTENER)


class Judge:
    """Says which processes the command may signal, limit or slow down: those it started."""

    def __init__(self, numbers):
        self.names = {number: name for name, number in numbers.items()}
        self.look = numbers["get_robust_list"]
        parent = os.getppid()
        if parent > 0 and self.process(parent) != errno.EPERM:
            raise ValueError("this kernel does not tell the processes outside from those inside")

    def process(self, pid):
        """
        0 when a process or thread is inside, else the error to answer. The
        kernel knows: this call needs the right to look into the other one,
        and Landlock leaves that only for what was started inside.
        """
        if pid == os.getpid():
            return errno.EPERM
        if pid <= 0:
            return errno.EINVAL
        head, size = ctypes.c_void_p(), ctypes.c_size_t()
        if libc.syscall(ctypes.c_long(self.look), ctypes.c_int(pid), ctypes.byref(head), ctypes.byref(size)) == 0:
            return 0
        return ctypes.get_errno()

    def group(self, group):
        """
        The same for a group. All of a group is in one session, and the
        command began one of its own: all of a group is inside, or none.
        """
        error = self.process(group)
        if error != errno.ESRCH:
            return error
        # The process that began it has ended. Any other of it will do.
        for pid in ids(group):
            try:
                if os.getpgid(pid) == group:
                    return self.process(pid)
            except ProcessLookupError:
                pass
        return errno.ESRCH

    def call(self, name, first, second, third):
        if name in ("kill", "fcntl"):
            target = first if name == "kill" else third
            if target == 0:
                return 0
            return self.process(target) if target > 0 else self.group(-target)
        if name in ("setpriority", "ioprio_set"):
            kind = first - (name == "ioprio_set")
            if kind not in (0, 1):
                return errno.EPERM  # All processes of a user.
            if second == 0:
                return 0
            return self.group(second) if kind else self.process(second)
        if name in ("tgkill", "rt_tgsigqueueinfo"):
            return self.process(first) or self.process(second)
        return self.process(first)

    def answer(self, listener):
        """Take one question and answer it: the call goes on, or fails with an error."""
        try:
            question = bytearray(80)
            fcntl.ioctl(listener, RECEIVE, question)
            asked, _, _, number = struct.unpack_from("=QIIi", question)
            # Each argument has 8 bytes, and an id is in the first 4.
            first, second, third = struct.unpack_from("=i4xi4xi4x", question, 32)
            error = self.call(self.names[number], first, second, third)
            # What decided are values and not addresses, so they cannot change now.
            fcntl.ioctl(listener, SEND, struct.pack("=QqiI", asked, 0, -error, 0 if error else CONTINUE))
        except OSError as error:
            # The one that asked has ended, or was interrupted and will ask again.
            if error.errno not in (errno.ENOENT, errno.EINTR):
                raise


# -------------------------------------------------------------- the run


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


def ids(first):
    """The ids given out since `first`. That is done in order, so a new one is the end of the search."""
    newest = os.fork()
    if newest == 0:
        os._exit(0)
    os.waitpid(newest, 0)
    # After the highest id the kernel begins again at the low ones.
    if newest > first:
        yield from range(first, newest)
    else:
        yield from range(first, 1 << 22)
        yield from range(2, newest)


def children(first):
    """
    The running children of this process with an id from `first` on. Orphans
    become its children too. Only a child of this process answers to waitpid:
    nothing else can be hit, and /proc is not needed.
    """
    for pid in ids(first):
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


def become(command, watched, machine, launcher):
    """In the child: give up what the command must not have, then turn into it."""
    status, what = FAILED, ""
    try:
        prctl(PR_SET_PDEATHSIG, signal.SIGKILL)
        # Out of the launcher's group, which it could signal with 0, and away from a terminal.
        os.setsid()
        listener = set_filter(*machine)
        socket.send_fds(launcher, [b"."], [listener])
        # Python ignores these two, and a command would inherit that.
        signal.signal(signal.SIGPIPE, signal.SIG_DFL)
        signal.signal(signal.SIGXFSZ, signal.SIG_DFL)
        signal.pthread_sigmask(signal.SIG_UNBLOCK, watched)
        # Also the listener: with it, the command could answer itself.
        os.closerange(3, 1024)
        status, what = 127, command[0] + ": "
        os.execvp(command[0], command)
    except OSError as error:
        sys.stderr.write("landlock: %s%s\n" % (what, error.strerror))
        sys.stderr.flush()
    finally:
        os._exit(status)


def reap(main):
    """
    Let go of the children that have ended. Orphans are among them, and who
    waits for one to be gone would wait for ever. Returns the status of `main`.
    """
    status = None
    try:
        while True:
            pid, ended_with = os.waitpid(-1, os.WNOHANG)
            if pid == 0:
                return status
            if pid == main:
                status = ended_with
    except ChildProcessError:
        return status


def signal_file(signals):
    """A file that can be read when one of these signals, which are blocked, has arrived."""
    mask = struct.pack("=Q120x", sum(1 << (number - 1) for number in signals))
    return checked("signalfd", libc.signalfd(-1, mask, os.O_CLOEXEC))


def run(command):
    """Run the command, end all it started, and return its exit status."""
    machine = this_machine()
    judge = Judge(machine[1])
    prctl(PR_SET_CHILD_SUBREAPER, 1)
    # When the harness itself is killed, this is told to stop.
    prctl(PR_SET_PDEATHSIG, signal.SIGTERM)
    # This process has no filter, so the command must not be able to take it over.
    prctl(PR_SET_DUMPABLE, 0)
    stops = {signal.SIGTERM, signal.SIGINT, signal.SIGHUP}
    watched = stops | {signal.SIGCHLD}
    signal.pthread_sigmask(signal.SIG_BLOCK, watched)
    arrived = signal_file(watched)

    here, there = socket.socketpair()
    main = os.fork()
    if main == 0:
        become(command, watched, machine, there)
    there.close()
    received = socket.recv_fds(here, 1, 1)[1]
    here.close()
    if not received:
        # It has said why.
        os.waitpid(main, 0)
        return FAILED
    listener = received[0]

    poll = select.poll()
    poll.register(arrived, select.POLLIN)
    poll.register(listener, select.POLLIN)
    kill_at = None
    while True:
        for file, event in poll.poll(200):
            if file == listener:
                if event & select.POLLIN:
                    judge.answer(listener)
                else:
                    poll.unregister(listener)  # Nobody is left to ask.
        got = signal.sigtimedwait(watched, 0)
        status = reap(main)
        if status is not None:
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
        status = run(command)
    except (OSError, ValueError) as error:
        # Paths and reasons only. The command can hold anything.
        sys.stderr.write("landlock: %s\n" % error)
        status = FAILED
    sys.exit(status)
