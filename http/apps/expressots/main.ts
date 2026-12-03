import { AppExpress, controller, Get } from "@expressots/adapter-express";
import { bootstrap, CreateModule } from "@expressots/core";

@controller("/")
class HelloController {
    @Get("/hello")
    hello(): { message: string } {
        return { message: "Hello, world" };
    }
}

class App extends AppExpress {
    private readonly container = this.configContainer([CreateModule([HelloController])]);

    globalConfiguration(): void {}
    async configureServices(): Promise<void> {}
    async postServerInitialization(): Promise<void> {}
    async serverShutdown(): Promise<void> {}
}

void bootstrap(App);
