import "reflect-metadata";
import { Controller, Get, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";

@Controller()
class HelloController {
    @Get("hello")
    hello(): { message: string } {
        return { message: "Hello, world" };
    }
}

@Module({ controllers: [HelloController] })
class AppModule {}

async function main(): Promise<void> {
    const app = await NestFactory.create(AppModule, { logger: false });
    await app.listen(Number(process.env.PORT), "127.0.0.1");
}

void main();
