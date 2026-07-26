"use client";

import { useEffect, useMemo, useState } from "react";
import { profileApi, UserProfile } from "@/lib/api/profile";
import { postApi, Post } from "@/lib/api/posts";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useToast } from "@/lib/toast";
import { buildPostImageUrl, clearSessionCookies, setSessionUser } from "@/lib/user-session";

export default function ProfilePage() {
    const router = useRouter();
    const toast = useToast();
    const [hydrated, setHydrated] = useState(false);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [posts, setPosts] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [authError, setAuthError] = useState(false);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editData, setEditData] = useState({ name: "", email: "" });
    const [isSaving, setIsSaving] = useState(false);
    const [uploadingImage, setUploadingImage] = useState(false);
    const [editingPostId, setEditingPostId] = useState<string | null>(null);
    const [editingPostTitle, setEditingPostTitle] = useState("");
    const [editingPostContent, setEditingPostContent] = useState("");
    const [isUpdatingPost, setIsUpdatingPost] = useState(false);
    const [newPostTitle, setNewPostTitle] = useState("");
    const [newPostContent, setNewPostContent] = useState("");
    const [newPostImage, setNewPostImage] = useState<File | null>(null);
    const [isCreatingPost, setIsCreatingPost] = useState(false);
    const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
    const [postSearchTerm, setPostSearchTerm] = useState("");
    const [deletePassword, setDeletePassword] = useState("");
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);
    const POST_PREVIEW_LENGTH = 280;

    const handleBack = () => {
        if (typeof window !== "undefined" && window.history.length > 1) {
            router.back();
            return;
        }
        router.push("/home");
    };

    const fetchProfile = async () => {
        try {
            setLoading(true);
            setAuthError(false);
            const response = await profileApi.getMyProfile();
            if (response.success && response.result) {
                const sortedPosts = [...(response.posts || [])].sort(
                    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
                );

                // Use the profile data directly from backend
                const userData: UserProfile = {
                    _id: response.result._id,
                    name: response.result.name,
                    email: response.result.email,
                    role: response.result.role,
                    profileImage: response.result.profileImage || "",
                    posts: sortedPosts
                };
                
                setProfile(userData);
                setPosts(sortedPosts);
                setEditData({ name: userData.name, email: userData.email });
                setSessionUser({
                    _id: userData._id,
                    name: userData.name,
                    email: userData.email,
                    role: userData.role,
                    profileImage: userData.profileImage,
                });
            } else {
                setAuthError(true);
            }
        } catch (error: any) {
            console.error("Error fetching profile:", error);
            if (error.response?.status === 401) {
                setAuthError(true);
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        setHydrated(true);
        fetchProfile();
    }, []);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        
        try {
            setIsSaving(true);
            const response = await profileApi.updateProfile(editData);
            if (response.success && response.result) {
                // Update profile with backend response
                setProfile(prev => prev ? { 
                    ...prev, 
                    name: response.result!.name,
                    email: response.result!.email,
                    _id: response.result!._id,
                    role: response.result!.role,
                    profileImage: response.result!.profileImage || prev.profileImage
                } : null);
                setIsEditMode(false);
                setSessionUser({
                    _id: response.result._id,
                    name: response.result.name,
                    email: response.result.email,
                    role: response.result.role,
                    profileImage: response.result.profileImage || "",
                });
                
                toast.success("Profile updated successfully!");
            } else {
                toast.error(response.message || "Failed to update profile");
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error updating profile");
        } finally {
            setIsSaving(false);
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith("image/")) {
            toast.error("Please select an image file");
            return;
        }

        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            toast.error("Image size should be less than 5MB");
            return;
        }

        try {
            setUploadingImage(true);
            const response = await profileApi.uploadProfileImage(file);
            if (response.success && response.result) {
                // Update profile with backend response
                setProfile(prev => prev ? { 
                    ...prev, 
                    profileImage: response.result!.profileImage || "",
                    name: response.result!.name,
                    email: response.result!.email,
                    _id: response.result!._id,
                    role: response.result!.role
                } : null);
                setSessionUser({
                    _id: response.result._id,
                    name: response.result.name,
                    email: response.result.email,
                    role: response.result.role,
                    profileImage: response.result.profileImage || "",
                });
                toast.success("Profile image uploaded successfully!");
            } else {
                toast.error(response.message || "Failed to upload image");
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error uploading image");
        } finally {
            setUploadingImage(false);
        }
    };

    const handleDeletePost = async (postId: string) => {
        const shouldDelete = await toast.confirm("Are you sure you want to delete this post?", "Delete Post");
        if (!shouldDelete) return;

        try {
            const response = await postApi.deletePost(postId);
            if (response.success) {
                setPosts((prevPosts) => prevPosts.filter((post) => post._id !== postId));
                toast.success("Post deleted successfully!");
            } else {
                toast.error(response.message || "Failed to delete post");
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error deleting post");
        }
    };

    const handleCreatePost = async (e: React.FormEvent) => {
        e.preventDefault();

        const trimmedTitle = newPostTitle.trim();
        const trimmedContent = newPostContent.trim();
        if (!trimmedTitle) {
            toast.error("Post heading cannot be empty");
            return;
        }
        if (!trimmedContent) {
            toast.error("Post content cannot be empty");
            return;
        }

        try {
            setIsCreatingPost(true);
            const response = await postApi.createPost(trimmedTitle, trimmedContent, newPostImage);

            if (response.success && response.result) {
                const createdPost: Post = {
                    ...response.result,
                    user: response.result.user || {
                        _id: profile!._id,
                        name: profile!.name,
                        email: profile!.email
                    }
                };

                setPosts((prevPosts) => [createdPost, ...prevPosts]);
                setNewPostTitle("");
                setNewPostContent("");
                setNewPostImage(null);
                toast.success("Post created successfully!");
            } else {
                toast.error(response.message || "Failed to create post");
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error creating post");
        } finally {
            setIsCreatingPost(false);
        }
    };

    const handleStartEditPost = (post: Post) => {
        setEditingPostId(post._id);
        setEditingPostTitle(post.title || "");
        setEditingPostContent(post.content);
    };

    const handleCancelEditPost = () => {
        setEditingPostId(null);
        setEditingPostTitle("");
        setEditingPostContent("");
    };

    const toggleExpandedPost = (postId: string) => {
        setExpandedPosts((prev) => ({
            ...prev,
            [postId]: !prev[postId]
        }));
    };

    const filteredProfilePosts = useMemo(() => {
        const query = postSearchTerm.trim().toLowerCase();
        if (!query) return posts;

        return posts.filter((post) => {
            const title = (post.title || "").toLowerCase();
            const content = (post.content || "").toLowerCase();
            return title.includes(query) || content.includes(query);
        });
    }, [posts, postSearchTerm]);

    const handleSaveEditedPost = async () => {
        if (!editingPostId) return;

        const trimmedTitle = editingPostTitle.trim();
        const trimmedContent = editingPostContent.trim();
        if (!trimmedTitle) {
            toast.error("Post heading cannot be empty");
            return;
        }
        if (!trimmedContent) {
            toast.error("Post content cannot be empty");
            return;
        }

        try {
            setIsUpdatingPost(true);
            const response = await postApi.updatePost(editingPostId, trimmedTitle, trimmedContent);

            if (response.success) {
                setPosts((prevPosts) =>
                    prevPosts.map((post) =>
                        post._id === editingPostId
                            ? { ...post, title: trimmedTitle, content: trimmedContent }
                            : post
                    )
                );
                setEditingPostId(null);
                setEditingPostTitle("");
                setEditingPostContent("");
                toast.success("Post updated successfully!");
            } else {
                toast.error(response.message || "Failed to update post");
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error updating post");
        } finally {
            setIsUpdatingPost(false);
        }
    };

    const handleDeleteAccount = async () => {
        const password = deletePassword.trim();
        if (!password) {
            toast.error("Please enter your password to delete account");
            return;
        }

        const shouldDelete = await toast.confirm(
            "This will permanently delete your account. This action cannot be undone.",
            "Delete Account"
        );

        if (!shouldDelete) return;

        try {
            setIsDeletingAccount(true);
            const response = await profileApi.deleteProfile(password);
            if (response.success) {
                clearSessionCookies();
                toast.success(response.message || "Account deleted successfully");
                router.replace("/login");
                return;
            }
            toast.error(response.message || "Failed to delete account");
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Error deleting account");
        } finally {
            setIsDeletingAccount(false);
        }
    };

    if (!hydrated) return null;

    if (loading) {
        return (
            <div className="profile-page min-h-screen bg-linear-to-br from-black via-zinc-950 to-slate-950">
                <div className="container mx-auto px-4 py-8 pt-20 max-w-7xl">
                    <div className="flex items-center justify-center min-h-100">
                        <div className="text-center">
                            <div className="animate-spin rounded-full h-16 w-16 border-4 border-amber-300/20 border-t-amber-300 mx-auto"></div>
                            <p className="mt-4 text-slate-300 text-lg">Loading your profile...</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (authError) {
        return (
            <div className="profile-page min-h-screen bg-linear-to-br from-black via-zinc-950 to-slate-950">
                <div className="container mx-auto px-4 py-8 pt-20 max-w-3xl">
                    <div className="bg-red-500/10 backdrop-blur-xl border border-red-500/30 rounded-2xl p-8 text-center shadow-lg shadow-black/40">
                        <svg className="w-20 h-20 text-red-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                        <h2 className="text-3xl font-bold text-white mb-2">Authentication Required</h2>
                        <p className="text-slate-300 mb-6 text-lg">You need to be logged in to view your profile.</p>
                        <button
                            onClick={() => router.push('/login')}
                            className="px-8 py-3 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 transition-colors font-semibold"
                        >
                            Go to Login
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!profile) return null;

    return (
        <div className="profile-page min-h-screen bg-linear-to-br from-black via-zinc-950 to-slate-950">
            {/* Decorative background elements */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-0 right-1/4 w-96 h-96 bg-amber-200/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-yellow-100/8 rounded-full blur-3xl"></div>
                <div className="absolute top-1/2 left-1/2 w-96 h-96 bg-orange-200/8 rounded-full blur-3xl"></div>
            </div>

            <div className="relative container mx-auto px-4 py-8 pt-20 max-w-7xl">
                <div className="mb-6 flex flex-wrap items-center gap-3">
                    {profile.role === "admin" ? (
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-800 border border-white/15 text-slate-300 rounded-lg hover:bg-zinc-700 transition-colors font-medium"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            Back to Admin Panel
                        </Link>
                    ) : (
                        <button
                            type="button"
                            onClick={handleBack}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-800 border border-white/15 text-slate-200 rounded-lg hover:bg-zinc-700 transition-colors font-medium"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                            </svg>
                            Back
                        </button>
                    )}
                    <Link
                        href={profile.role === "admin" ? "/admin/change-password" : "/change-password"}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 transition-colors font-semibold"
                    >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 11-3.75 1H3v4h2v2h2v2h3l2.25-2.25A2 2 0 1015 7z" />
                        </svg>
                        Change Password
                    </Link>
                </div>
                <div className="bg-zinc-900/60 backdrop-blur-xl rounded-2xl shadow-lg shadow-black/40 overflow-hidden border border-white/10">
                    {/* Header Section with Bold Gradient */}
                    <div className="relative bg-zinc-900 h-44 overflow-hidden border-b border-white/10">
                        <div className="absolute inset-0 bg-black/20"></div>
                        <div className="absolute inset-0 bg-linear-to-t from-slate-900/50 to-transparent"></div>
                        {/* Animated pattern overlay */}
                        <div className="absolute inset-0 opacity-20">
                            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(251,191,36,0.16),transparent_55%)]"></div>
                        </div>
                    </div>
                    
                    {/* Profile Info Section */}
                    <div className="px-6 sm:px-8 pb-8">
                        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6 -mt-20 mb-8">
                            {/* Profile Image with Glow Effect */}
                            <div className="relative">
                                <div className="absolute inset-0 bg-linear-to-br from-amber-300/70 to-yellow-200/50 rounded-full blur-xl opacity-40"></div>
                                <div className="relative w-40 h-40 rounded-full border-4 border-zinc-900 bg-zinc-900 overflow-hidden shadow-2xl ring-4 ring-amber-200/25">
                                    {profile.profileImage ? (
                                        <img
                                            src={`${process.env.NEXT_PUBLIC_API_BASE_URL}${profile.profileImage}`}
                                            alt={profile.name}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-full bg-linear-to-br from-zinc-700 via-zinc-800 to-black flex items-center justify-center text-amber-100 text-5xl font-bold">
                                            {profile.name[0]?.toUpperCase()}
                                        </div>
                                    )}
                                </div>
                                <label
                                    htmlFor="profile-image"
                                    className="absolute bottom-2 right-2 bg-amber-300 text-slate-950 p-3 rounded-full cursor-pointer hover:bg-amber-200 shadow-xl hover:scale-110 transition-transform"
                                >
                                    {uploadingImage ? (
                                        <div className="animate-spin h-6 w-6 border-2 border-white border-t-transparent rounded-full"></div>
                                    ) : (
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                                        </svg>
                                    )}
                                </label>
                                <input
                                    id="profile-image"
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageUpload}
                                    className="hidden"
                                    disabled={uploadingImage}
                                />
                            </div>

                            {/* Name and Role */}
                            <div className="flex-1">
                                <h1 className="text-4xl font-extrabold bg-linear-to-r from-amber-100 via-amber-300 to-yellow-100 bg-clip-text text-transparent mb-2">
                                    {profile.name}
                                </h1>
                                <p className="text-slate-300 text-lg mb-3 flex items-center gap-2">
                                    <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A9 9 0 1118.88 17.804M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                    </svg>
                                    {profile.name}
                                </p>
                                <span className="inline-flex items-center gap-2 px-4 py-2 bg-amber-200/10 border border-amber-200/30 text-amber-100 text-sm font-bold rounded-full backdrop-blur-sm">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                    </svg>
                                    {profile.role.toUpperCase()}
                                </span>
                            </div>

                            {/* Edit Button */}
                            {!isEditMode && (
                                <button
                                    onClick={() => setIsEditMode(true)}
                                    className="px-6 py-3 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 transition-colors flex items-center gap-2 font-semibold"
                                >
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                    Edit Profile
                                </button>
                            )}
                        </div>

                        {/* Edit Form */}
                        {isEditMode && (
                            <div className="bg-zinc-900/70 backdrop-blur-xl rounded-2xl p-6 mb-8 border border-white/10">
                                <h3 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
                                    <svg className="w-6 h-6 text-amber-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                    Edit Profile
                                </h3>
                                <form onSubmit={handleUpdateProfile} className="space-y-5">
                                    <div>
                                        <label className="block text-sm font-bold text-slate-300 mb-2">Name</label>
                                        <input
                                            type="text"
                                            value={editData.name}
                                            onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                                            className="w-full px-4 py-3 bg-black/50 border border-white/15 rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200/50 transition-all text-white placeholder-slate-500"
                                            required
                                            minLength={2}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-slate-300 mb-2">Email</label>
                                        <input
                                            type="email"
                                            value={editData.email}
                                            onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                                            className="w-full px-4 py-3 bg-black/50 border border-white/15 rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200/50 transition-all text-white placeholder-slate-500"
                                            required
                                        />
                                    </div>
                                    <div className="flex gap-3 pt-2">
                                        <button
                                            type="submit"
                                            disabled={isSaving}
                                            className="px-8 py-3 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 disabled:bg-gray-500 transition-colors font-semibold"
                                        >
                                            {isSaving ? "Saving..." : "Save Changes"}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsEditMode(false);
                                                setEditData({ name: profile.name, email: profile.email });
                                                setDeletePassword("");
                                            }}
                                            className="px-8 py-3 border border-white/20 text-slate-300 rounded-lg hover:bg-slate-700/50 transition-colors font-semibold"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </form>

                                <div className="mt-8 border-t border-red-500/30 pt-6">
                                    <h4 className="text-lg font-bold text-red-300 mb-2">Delete Account</h4>
                                    <p className="text-sm text-slate-400 mb-4">
                                        Enter your password and delete your account permanently.
                                    </p>
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                        <input
                                            type="password"
                                            value={deletePassword}
                                            onChange={(e) => setDeletePassword(e.target.value)}
                                            placeholder="Enter password to confirm"
                                            className="w-full sm:max-w-xs px-4 py-3 bg-black/50 border border-red-500/40 rounded-lg focus:ring-2 focus:ring-red-500/40 focus:border-red-500 transition-all text-white placeholder-slate-500"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleDeleteAccount}
                                            disabled={isDeletingAccount}
                                            className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-red-500/60 disabled:cursor-not-allowed transition-colors font-semibold"
                                        >
                                            {isDeletingAccount ? "Deleting..." : "Delete Account"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Stats with Bold Colors */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                            <div className="relative bg-zinc-900/70 backdrop-blur-xl rounded-2xl p-6 text-center border border-white/10 hover:border-amber-200/30 transition-colors">
                                <div className="absolute inset-0 bg-linear-to-br from-amber-200/6 to-transparent rounded-2xl"></div>
                                <svg className="w-12 h-12 text-amber-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <div className="relative text-5xl font-extrabold bg-linear-to-r from-amber-100 to-amber-300 bg-clip-text text-transparent">
                                    {posts.length}
                                </div>
                                <div className="text-slate-300 text-sm font-semibold mt-2">Blog Posts</div>
                            </div>
                            <div className="relative bg-zinc-900/70 backdrop-blur-xl rounded-2xl p-6 text-center border border-white/10 hover:border-amber-200/30 transition-colors">
                                <div className="absolute inset-0 bg-linear-to-br from-amber-200/8 to-transparent rounded-2xl"></div>
                                <svg className="w-12 h-12 text-amber-200 mx-auto mb-3" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                                </svg>
                                <div className="relative text-5xl font-extrabold bg-linear-to-r from-amber-100 to-amber-300 bg-clip-text text-transparent">
                                    {posts.reduce((acc, post) => acc + (post.likes?.length || 0), 0)}
                                </div>
                                <div className="text-slate-300 text-sm font-semibold mt-2">Total Likes</div>
                            </div>
                            <div className="relative bg-zinc-900/70 backdrop-blur-xl rounded-2xl p-6 text-center border border-white/10 hover:border-amber-200/30 transition-colors">
                                <div className="absolute inset-0 bg-linear-to-br from-amber-200/8 to-transparent rounded-2xl"></div>
                                <svg className="w-12 h-12 text-amber-200 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                </svg>
                                <div className="relative text-3xl font-extrabold bg-linear-to-r from-amber-100 to-amber-300 bg-clip-text text-transparent">
                                    {profile.role === "admin" ? "ADMIN" : "USER"}
                                </div>
                                <div className="text-slate-300 text-sm font-semibold mt-2">Account Type</div>
                            </div>
                        </div>

                        {/* Create Post */}
                        <div className="bg-zinc-900/65 backdrop-blur-xl rounded-2xl p-6 mb-8 border border-white/10">
                            <h2 className="text-2xl font-bold text-white mb-4">Create Post</h2>
                            <form onSubmit={handleCreatePost} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-bold text-slate-300 mb-2">Heading</label>
                                    <input
                                        type="text"
                                        value={newPostTitle}
                                        onChange={(e) => setNewPostTitle(e.target.value)}
                                        maxLength={120}
                                        className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200"
                                        placeholder="Write a heading..."
                                        required
                                    />
                                </div>
                                <textarea
                                    value={newPostContent}
                                    onChange={(e) => setNewPostContent(e.target.value)}
                                    rows={5}
                                    maxLength={5000}
                                    className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200 resize-none"
                                    placeholder="Write your new blog post..."
                                    required
                                />
                                <div>
                                    <label className="block text-sm font-bold text-slate-300 mb-2">Post Image (optional)</label>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={(e) => setNewPostImage(e.target.files?.[0] || null)}
                                        className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200"
                                    />
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm text-slate-400">{newPostTitle.length} / 120 · {newPostContent.length} / 5000</p>
                                    <button
                                        type="submit"
                                        disabled={isCreatingPost || !newPostTitle.trim() || !newPostContent.trim()}
                                        className="min-h-10 px-5 py-2 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 disabled:bg-amber-200/60 disabled:cursor-not-allowed transition-colors"
                                    >
                                        {isCreatingPost ? "Publishing..." : "Publish"}
                                    </button>
                                </div>
                            </form>
                        </div>

                        {/* My Posts */}
                        <div>
                            <h2 className="text-3xl font-extrabold text-white mb-6 flex items-center gap-3">
                                <svg className="w-8 h-8 text-amber-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                </svg>
                                My Blog Posts
                            </h2>

                            <div className="mb-5">
                                <input
                                    type="text"
                                    value={postSearchTerm}
                                    onChange={(e) => setPostSearchTerm(e.target.value)}
                                    placeholder="Search your blogs by heading or content..."
                                    className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200"
                                />
                            </div>

                            {posts.length === 0 ? (
                                <div className="text-center py-16 bg-zinc-900/65 backdrop-blur-xl rounded-2xl border border-white/10 shadow-lg shadow-black/40">
                                    <svg className="w-20 h-20 text-slate-500 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                    </svg>
                                    <p className="text-slate-300 text-lg mb-6">You haven't posted anything yet.</p>
                                    <button
                                        onClick={() => router.push('/blogs')}
                                        className="px-8 py-3 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 transition-colors font-semibold"
                                    >
                                        Create Your First Post
                                    </button>
                                </div>
                            ) : filteredProfilePosts.length === 0 ? (
                                <div className="text-center py-12 bg-zinc-900/65 backdrop-blur-xl rounded-2xl border border-white/10 shadow-lg shadow-black/40">
                                    <p className="text-slate-300 text-lg">No matching blogs found.</p>
                                    <button
                                        type="button"
                                        onClick={() => setPostSearchTerm("")}
                                        className="mt-4 min-h-10 px-4 py-2 rounded-lg border border-white/20 text-slate-200 hover:bg-white/10 transition-colors"
                                    >
                                        Clear Search
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {filteredProfilePosts.map((post) => (
                                        <div key={post._id} className="group relative bg-zinc-900/65 backdrop-blur-xl rounded-2xl p-6 hover:bg-zinc-900/80 transition-all border border-white/10 hover:border-amber-200/30 shadow-lg shadow-black/35">
                                            <div className="absolute top-0 right-0 w-32 h-32 bg-linear-to-br from-amber-200/10 to-transparent rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                            <div className="relative flex justify-between items-start mb-4">
                                                <p className="text-sm text-slate-400 flex items-center gap-2 font-medium">
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                                    </svg>
                                                    {new Date(post.date).toLocaleDateString("en-US", {
                                                        year: "numeric",
                                                        month: "long",
                                                        day: "numeric"
                                                    })}
                                                </p>
                                                <div className="flex items-center gap-3">
                                                    <span className="flex items-center gap-2 px-3 py-1 bg-amber-200/10 border border-amber-200/30 text-amber-100 text-sm font-bold rounded-full backdrop-blur-sm">
                                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                                                            <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                                                        </svg>
                                                        {post.likes?.length || 0}
                                                    </span>
                                                    <button
                                                        onClick={() => handleStartEditPost(post)}
                                                        className="min-h-10 min-w-10 text-amber-200 hover:text-amber-100 transition-colors p-2 hover:bg-amber-200/20 rounded"
                                                        title="Edit post"
                                                    >
                                                        <svg
                                                            className="w-5 h-5"
                                                            fill="none"
                                                            stroke="currentColor"
                                                            viewBox="0 0 24 24"
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                strokeWidth={2}
                                                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                                            />
                                                        </svg>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeletePost(post._id)}
                                                        className="min-h-10 min-w-10 text-red-300 hover:text-red-200 transition-colors p-2 hover:bg-red-500/20 rounded"
                                                        title="Delete post"
                                                    >
                                                        <svg
                                                            className="w-5 h-5"
                                                            fill="none"
                                                            stroke="currentColor"
                                                            viewBox="0 0 24 24"
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                strokeWidth={2}
                                                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                                            />
                                                        </svg>
                                                    </button>
                                                </div>
                                            </div>
                                            {editingPostId === post._id ? (
                                                <div className="space-y-3">
                                                    <input
                                                        value={editingPostTitle}
                                                        onChange={(e) => setEditingPostTitle(e.target.value)}
                                                        maxLength={120}
                                                        className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200"
                                                        placeholder="Post heading"
                                                    />
                                                    <textarea
                                                        value={editingPostContent}
                                                        onChange={(e) => setEditingPostContent(e.target.value)}
                                                        rows={5}
                                                        maxLength={5000}
                                                        className="w-full px-4 py-3 border border-white/15 bg-black/50 text-white rounded-lg focus:ring-2 focus:ring-amber-300/40 focus:border-amber-200 resize-none"
                                                    />
                                                    <div className="flex items-center justify-end gap-3">
                                                        <button
                                                            type="button"
                                                            onClick={handleCancelEditPost}
                                                            disabled={isUpdatingPost}
                                                            className="min-h-10 px-4 py-2 border border-white/20 text-slate-200 rounded-lg hover:bg-white/10 disabled:opacity-60 transition-colors"
                                                        >
                                                            Cancel
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={handleSaveEditedPost}
                                                            disabled={isUpdatingPost || !editingPostTitle.trim() || !editingPostContent.trim()}
                                                            className="min-h-10 px-4 py-2 bg-amber-300 text-slate-950 rounded-lg hover:bg-amber-200 disabled:bg-amber-200/60 disabled:cursor-not-allowed transition-colors"
                                                        >
                                                            {isUpdatingPost ? "Saving..." : "Save"}
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div>
                                                    <h3 className="text-xl font-semibold text-white mb-3">
                                                        {post.title || "Untitled"}
                                                    </h3>
                                                    {post.image && (
                                                        <img
                                                            src={buildPostImageUrl(post.image)}
                                                            alt={post.title || "Post image"}
                                                            className="mb-4 w-full max-h-96 object-cover rounded-lg border border-white/10"
                                                        />
                                                    )}
                                                    <p className="text-slate-200 leading-relaxed whitespace-pre-wrap">
                                                        {expandedPosts[post._id] || post.content.length <= POST_PREVIEW_LENGTH
                                                            ? post.content
                                                            : `${post.content.slice(0, POST_PREVIEW_LENGTH)}...`}
                                                    </p>
                                                    {post.content.length > POST_PREVIEW_LENGTH && (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleExpandedPost(post._id)}
                                                            className="mt-2 text-sm text-amber-200 hover:text-amber-100 transition-colors"
                                                        >
                                                            {expandedPosts[post._id] ? "Show less" : "Read more"}
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
