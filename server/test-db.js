import "dotenv/config";
import mongoose from "mongoose";
import User from "./models/User.js";

async function testDatabase() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        console.log("MongoDB connected!");

        const users = await User.find();

        console.log("Users in database:");
        console.log(users);

    } catch (error) {
        console.error("Database error:", error);
    } finally {
        await mongoose.connection.close();
    }
}

testDatabase();