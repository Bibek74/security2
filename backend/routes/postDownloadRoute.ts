import { Router } from "express";
import path from "path";

const postDownloadRouter = Router();
const postDirectory = path.join(process.cwd(), "storage", "posts", "public");

postDownloadRouter.get("/download", (req, res) => {
    const requestedFile = typeof req.query.file === "string"
        ? req.query.file
        : "blog-post-export.txt";

    const resolvedPath = path.resolve(postDirectory, requestedFile);
    const relativePath = path.relative(postDirectory, resolvedPath);
    if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
        res.status(400).json({ message: "Invalid post export path" });
        return;
    }

    res.download(resolvedPath, path.basename(resolvedPath), (error) => {
        if (error && !res.headersSent) {
            res.status(404).json({ message: "Post export not found" });
        }
    });
});

export default postDownloadRouter;
