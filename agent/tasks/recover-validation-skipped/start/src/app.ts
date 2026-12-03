import { AppExpress } from "@expressots/adapter-express";
import { AppContainer } from "@expressots/core";
import { AppModule } from "./app.module";

export class App extends AppExpress {
    private readonly container: AppContainer = this.configContainer([
        AppModule,
    ]);

    globalConfiguration(): void {
        this.setGlobalRoutePrefix("/api");
    }

    async configureServices(): Promise<void> {
        this.Middleware.parse();
        this.Middleware.addValidation();
    }

    async postServerInitialization(): Promise<void> {}

    async serverShutdown(): Promise<void> {}
}
