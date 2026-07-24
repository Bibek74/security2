import mongoose from "mongoose";
import { logger } from "../utils/logger.js";

export const DBconnection = async () => {
    try {
        const mongoURI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/blogApp";
        await mongoose.connect(mongoURI);
        logger.info("database_connected");
    } catch (error) {
        logger.error("database_connection_failed", {
            message: error instanceof Error ? error.message : "Unknown database error"
        });
        process.exit(1);
    }
};
