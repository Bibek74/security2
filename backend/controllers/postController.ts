import { Request, Response } from "express";
import userModel from "../models/user.js";
import postModel from "../models/post.js";
import { createPostSchema, updatePostSchema } from "../validators/validation.js";

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
}[character] as string));

export class PostController {
    previewPost = (req: Request, res: Response): void => {
        const content = typeof req.query.content === "string" ? req.query.content : "Post preview";
        if (/[<>]/.test(content)) {
            res.status(400).send({
                success: false,
                message: "HTML markup is not allowed in post previews"
            });
            return;
        }
        res.type("html").send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Blogify Post Preview</title></head>
<body><main><h1>Blogify Post Preview</h1><article>${escapeHtml(content)}</article></main></body>
</html>`);
    };

    // New Post
    addNewPost = async (req: Request, res: Response): Promise<void> => {
        try {
            const imagePath = req.file ? `/uploads/${req.file.filename}` : undefined;

            // Validate request body
            const validatedData = createPostSchema.parse({
                ...req.body,
                image: imagePath
            });
            
            const user = await userModel.findOne({ _id: req.user!.userId });
            if (!user) {
                res.send({
                    message: "User not found",
                    success: false
                });
                return;
            }
            const createdPost = await postModel.create({
                user: user._id,
                title: validatedData.title,
                content: validatedData.content,
                image: validatedData.image || "",
                favorites: [],
                comments: []
            });
            user.posts.push(createdPost._id as any);
            await user.save();
            res.send({
                message: "Post created successfully!",
                result: createdPost,
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // GET All Post
    getAllPost = async (req: Request, res: Response): Promise<void> => {
        try {
            const allPosts = await postModel
                .find()
                .populate("user", "name profileImage")
                .populate("comments.user", "name profileImage")
                .sort({ date: -1 });
            res.send({
                message: "Posts fetched successfully!",
                result: allPosts,
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Like/Unlike a post By id
    likeUnlikeById = async (req: Request, res: Response): Promise<void> => {
        try {
            const post = await postModel.findOne({ _id: req.params.id });
            if (!post) {
                res.send({
                    message: "Post not found",
                    success: false
                });
                return;
            }
            if (post.likes.includes(req.user!.userId as any)) {
                // Already liked --> remove like
                await postModel.findOneAndUpdate(
                    { _id: req.params.id },
                    { $pull: { likes: req.user!.userId } }
                );
                res.send({
                    message: "Like Removed",
                    success: true
                });
                return;
            } else {
                post.likes.push(req.user!.userId as any);
                await post.save();
                res.send({
                    message: "Liked",
                    success: true
                });
            }
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Get Total Likes By post id
    getTotalLikesById = async (req: Request, res: Response): Promise<void> => {
        try {
            const post = await postModel.findOne({ _id: req.params.id });
            if (!post) {
                res.send({
                    message: "Post not found",
                    success: false
                });
                return;
            }
            const totalLikes = post.likes.length;
            const likedby = await userModel.find({ _id: post.likes }).select("name");
            res.send({
                message: "Likes",
                post: post,
                totalLikes: totalLikes,
                likedby: likedby,
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Favorite/Unfavorite a post By id
    favoriteUnfavoriteById = async (req: Request, res: Response): Promise<void> => {
        try {
            const post = await postModel.findOne({ _id: req.params.id });
            if (!post) {
                res.send({
                    message: "Post not found",
                    success: false
                });
                return;
            }

            if (post.favorites.includes(req.user!.userId as any)) {
                await postModel.findOneAndUpdate(
                    { _id: req.params.id },
                    { $pull: { favorites: req.user!.userId } }
                );
                res.send({
                    message: "Removed from favorites",
                    success: true
                });
                return;
            }

            post.favorites.push(req.user!.userId as any);
            await post.save();
            res.send({
                message: "Added to favorites",
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Add Comment By post id
    addCommentById = async (req: Request, res: Response): Promise<void> => {
        try {
            const text = req.body?.text?.trim();

            if (!text) {
                res.status(400).send({
                    message: "Comment cannot be empty",
                    success: false
                });
                return;
            }

            const post = await postModel.findOne({ _id: req.params.id });
            if (!post) {
                res.status(404).send({
                    message: "Post not found",
                    success: false
                });
                return;
            }

            post.comments.push({
                user: req.user!.userId as any,
                text,
                date: new Date()
            } as any);

            await post.save();

            res.send({
                message: "Comment added successfully",
                success: true
            });
        } catch (err) {
            res.status(500).send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Update Post By post id 
    updatePostById = async (req: Request, res: Response): Promise<void> => {
        try {
            const imagePath = req.file ? `/uploads/${req.file.filename}` : undefined;

            // Validate request body
            const validatedData = updatePostSchema.parse({
                ...req.body,
                image: imagePath
            });

            const existingPost = await postModel.findOne({ _id: req.params.id });
            if (!existingPost) {
                res.status(404).send({
                    message: "Post not found",
                    success: false
                });
                return;
            }

            const isOwner = existingPost.user.toString() === req.user!.userId;
            const isAdmin = req.user?.role === "admin";

            if (!isOwner && !isAdmin) {
                res.status(403).send({
                    message: "You are not authorized to update this post",
                    success: false
                });
                return;
            }
            
            const updatedPost = await postModel.findOneAndUpdate(
                { _id: req.params.id },
                {
                    ...(validatedData.title !== undefined ? { title: validatedData.title } : {}),
                    content: validatedData.content,
                    ...(validatedData.image ? { image: validatedData.image } : {})
                }
            );
            if (!updatedPost) {
                res.send({
                    message: "Post not found",
                    success: false
                });
                return;
            }
            const post = await postModel.findOne({ _id: req.params.id });
            res.send({
                message: "Post updated successfully!",
                result: post,
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // View My Posts
    viewMyPost = async (req: Request, res: Response): Promise<void> => {
        try {
            const myPosts = await userModel
                .findOne({ _id: req.user!.userId })
                .select("posts")
                .populate({
                    path: "posts",
                    populate: {
                        path: "user",
                        select: "name profileImage"
                    }
                });
            res.send({
                message: `Author: ${req.user!.name}`,
                result: myPosts,
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };

    // Delete Post By post id
    deletePostById = async (req: Request, res: Response): Promise<void> => {
        try {
            const post = await postModel.findOne({ _id: req.params.id });
            if (!post) {
                res.status(404).send({
                    message: "Post not found",
                    success: false
                });
                return;
            }

            const isOwner = post.user.toString() === req.user!.userId;
            const isAdmin = req.user?.role === "admin";

            if (!isOwner && !isAdmin) {
                res.status(403).send({
                    message: "You are not authorized to delete this post",
                    success: false
                });
                return;
            }

            await postModel.findOneAndDelete({ _id: req.params.id });

            await userModel.findOneAndUpdate(
                { _id: post.user },
                { $pull: { posts: req.params.id } }
            );

            res.send({
                message: "Post deleted successfully!",
                success: true
            });
        } catch (err) {
            res.send({
                message: (err as Error).message ?? "Unknown error",
                success: false
            });
        }
    };
}
