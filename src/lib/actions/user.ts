"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

export interface UserProfile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  google_avatar_url?: string | null;
  avatar_source_preference?: "google" | "platform";
  role: string;
  approval_status?: "pending" | "approved" | "rejected" | "suspended";
  auth_provider?: "email" | "google" | "invitation";
  preferences: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface UserActivity {
  id: string;
  user_id: string;
  activity_type: string;
  module: string | null;
  description: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

// Get current user profile
export async function getUserProfile(): Promise<UserProfile | null> {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  // Try to get profile from database
  const { data, error } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error) {
    // If table doesn't exist or profile not found, return a default profile
    console.error("Error fetching user profile:", error);
    return {
      id: user.id,
      email: user.email || "",
      first_name: user.user_metadata?.first_name || null,
      last_name: user.user_metadata?.last_name || null,
      avatar_url: user.user_metadata?.avatar_url || null,
      role: "user",
      preferences: {},
      created_at: user.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  return data;
}

// Update user profile
export async function updateUserProfile(updates: {
  first_name?: string;
  last_name?: string;
  avatar_url?: string | null;
  avatar_source_preference?: "google" | "platform";
  preferences?: Record<string, any>;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  // Never persist data-URL images in the profile row — they blow past
  // request/body limits. Use uploadAvatar() for picture changes.
  if (typeof updates.avatar_url === "string" && updates.avatar_url.startsWith("data:")) {
    throw new Error("Upload the image file instead of pasting it as text.");
  }

  const { error } = await supabase
    .from("user_profiles")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) throw new Error(error.message);

  await trackActivity({
    activity_type: "update",
    module: "settings",
    description: "Updated profile settings",
  });

  revalidatePath("/settings");
  return { success: true };
}

// Track user activity
export async function trackActivity(activity: {
  activity_type: "login" | "logout" | "page_view" | "create" | "update" | "delete" | "search";
  module?: string;
  description?: string;
  metadata?: Record<string, any>;
}) {
  try {
    const supabase = await createClient();
    
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from("user_activities")
      .insert({
        user_id: user.id,
        ...activity,
      });

    if (error) {
      console.error("Error tracking activity:", error);
    }
  } catch (error) {
    // Silently fail if table doesn't exist
    console.error("Error tracking activity:", error);
  }
}

// Get user activities
export async function getUserActivities(limit = 50): Promise<UserActivity[]> {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("user_activities")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Error fetching activities:", error);
    return [];
  }

  return data || [];
}

// Get activity stats
export async function getActivityStats() {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("user_activities")
    .select("activity_type, module, created_at")
    .eq("user_id", user.id);

  if (error) return null;

  const today = new Date().toISOString().split('T')[0];
  const todayActivities = data?.filter(a => a.created_at.startsWith(today)).length || 0;

  const moduleStats = data?.reduce((acc: Record<string, number>, activity) => {
    if (activity.module) {
      acc[activity.module] = (acc[activity.module] || 0) + 1;
    }
    return acc;
  }, {}) || {};

  return {
    totalActivities: data?.length || 0,
    todayActivities,
    moduleStats,
    lastActivity: data?.[0]?.created_at || null,
  };
}

// Sign out
export async function signOut() {
  const supabase = await createClient();
  
  // Track logout activity
  await trackActivity({
    activity_type: "logout",
    description: "User signed out",
  });

  const { error } = await supabase.auth.signOut();
  if (error) throw error;

  return { success: true };
}

/** Uploads a profile picture to Storage and stores the public URL on the profile. */
export async function uploadAvatar(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Choose an image to upload.");
  }
  if (!file.type.startsWith("image/")) {
    throw new Error("Profile pictures must be an image (JPEG, PNG, WebP, or GIF).");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Profile pictures must be 5 MB or smaller.");
  }

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const filePath = `${user.id}/${Date.now()}.${ext || "jpg"}`;

  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(filePath, file, { contentType: file.type, upsert: true });

  if (uploadError) {
    if (/bucket not found|not found/i.test(uploadError.message)) {
      throw new Error(
        "Avatar storage is not set up yet. Run supabase/migrations/00000000000007_avatars_storage.sql in the Supabase SQL Editor."
      );
    }
    throw new Error(uploadError.message);
  }

  const { data } = supabase.storage.from("avatars").getPublicUrl(filePath);

  await updateUserProfile({
    avatar_url: data.publicUrl,
    avatar_source_preference: "platform",
  });

  return { url: data.publicUrl };
}
