import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://placeholder.supabase.co";

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "placeholder-key";

export const isSupabaseConfigured = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface UserSubmission {
  name: string;
  phone: string;
  gender: string;
  dob: string;
}

async function ensureProjectExists(registrationNumber: string, projectName: string): Promise<number | null> {
  try {
    const { data: project } = await supabase
      .from("projects")
      .select("project_id")
      .eq("registration_number", registrationNumber)
      .maybeSingle();

    if (project) {
      return project.project_id;
    }

    console.log("Project not found, creating new project...");
    const { data: newProject, error: insertError } = await supabase
      .from("projects")
      .insert([
        {
          registration_number: registrationNumber,
          project_name: projectName,
          registered_people_count: 0,
        },
      ])
      .select("project_id")
      .maybeSingle();

    if (insertError) {
      console.error("Error creating project:", insertError);
      return null;
    }

    return newProject?.project_id || null;
  } catch (err) {
    console.error("Exception in ensureProjectExists:", err);
    return null;
  }
}

export async function submitWaitlist(
  data: UserSubmission,
  projectId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const numericProjectId = await ensureProjectExists(projectId, 
      projectId === "damusia" ? "Damusia" : projectId
    );

    if (!numericProjectId) {
      return {
        success: false,
        error: "Unable to create or find project.",
      };
    }

    // Check for existing user
    const { data: existingUsers, error: checkError } = await supabase
      .from("interested_users")
      .select("id")
      .eq("project_id", numericProjectId)
      .eq("phone_number", data.phone.trim())
      .limit(1);

    if (checkError) {
      return {
        success: false,
        error: checkError.message,
      };
    }

    if (existingUsers && existingUsers.length > 0) {
      return {
        success: false,
        error: "This phone number is already registered.",
      };
    }

    // Insert new user
    const { error: insertError } = await supabase
      .from("interested_users")
      .insert([
        {
          project_id: numericProjectId,
          full_name: data.name.trim(),
          phone_number: data.phone.trim(),
          gender: data.gender === "male" ? "Male" : "Female",
          date_of_birth: data.dob,
        },
      ]);

    if (insertError) {
      return {
        success: false,
        error: insertError.message,
      };
    }

    // Update the registered_people_count
    // First get current count
    const { data: projectData } = await supabase
      .from("projects")
      .select("registered_people_count")
      .eq("project_id", numericProjectId)
      .single();
    
    if (projectData) {
      const newCount = (projectData.registered_people_count || 0) + 1;
      await supabase
        .from("projects")
        .update({ registered_people_count: newCount })
        .eq("project_id", numericProjectId);
    }

    return { success: true };
  } catch (err) {
    console.error("Submission exception:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Database connection failed",
    };
  }
}

export async function logClick(
  visitorId: string,
  projectId: string,
  clickedJoin: boolean = true
): Promise<void> {
  console.log("Analytics Event:", {
    visitorId,
    projectId,
    clickedJoin,
  });
}

export async function getInterestCount(
  projectId: string
): Promise<number> {
  try {
    const { data: projectData, error: projectError } = await supabase
      .from("projects")
      .select("project_id, registered_people_count")
      .eq("registration_number", projectId)
      .maybeSingle();

    if (projectError || !projectData) {
      return 0;
    }

    // Return the registered_people_count from projects table
    return projectData.registered_people_count || 0;
  } catch (err) {
    console.error("Count exception:", err);
    return 0;
  }
}

export { supabase };