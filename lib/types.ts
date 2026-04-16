export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type LookSolution = {
  id: string;
  title: string;
  summary: string;
  hair: string;
  outfit: string;
  accessories: string;
  makeup: string;
  vibe: string;
  avoid: string;
};

export type UserProfile = {
  bodyTypeGuess?: string;
  skinToneGuess?: string;
  styleKeywords: string[];
  constraints: string[];
  goals: string[];
  lifestyle?: string;
  budgetHint?: string;
  notes: string;
};

export type StylistRequest = {
  phase: "discovery" | "solutions" | "refine";
  requirements: string;
  imageBase64?: string | null;
  imageMime?: string | null;
  messages: ChatMessage[];
  userProfile: UserProfile;
  solutions?: LookSolution[] | null;
  refineHint?: string | null;
};

export type StylistResponse = {
  reply: string;
  userProfile: UserProfile;
  solutions?: LookSolution[] | null;
  suggestedNextPhase?: "discovery" | "solutions" | "refine" | "done";
};
