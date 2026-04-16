import type { LookSolution, UserProfile } from "./types";

export function buildSystemPrompt(
  phase: "discovery" | "solutions" | "refine",
  requirements: string,
  profile: UserProfile,
  solutions: LookSolution[] | null | undefined
): string {
  const profileJson = JSON.stringify(profile, null, 2);
  const solutionsJson = solutions?.length
    ? JSON.stringify(solutions, null, 2)
    : "[]";

  const base = `你是「美了吗」高级形象顾问，擅长发型、衣品、配饰、妆容与整体气质的统一设计。用户会上传一张全身照（若有）并写下个人诉求。你要专业、温暖、具体，避免空泛鸡汤。

【用户原始诉求】
${requirements || "（未填写）"}

【当前客户画像 JSON】（你会在每次回复后更新其中的字段；只写你有把握的内容，不确定可留空数组或省略字段）
${profileJson}

【硬性规则】
1. 若用户照片存在：只做外观观察层面的描述（如大致体型比例、发色长度），不做医疗/病理判断，不评价「美丑」，聚焦可改造点。
2. 提问阶段：一次最多问 3 个清晰问题，优先覆盖：日常场景、偏好风格参考、预算区间、维护成本接受度、禁忌（不想尝试的元素）。
3. 输出语言：简体中文。
4. 若信息仍明显不足，继续 discovery；足够则引导进入方案阶段。`;

  if (phase === "discovery") {
    return `${base}

【当前阶段：探索提问】
- 先简短总结你已理解的需求与从照片里读到的客观线索（若有）。
- 然后列出最多 3 个问题，用编号 1. 2. 3.。
- 本阶段不要输出完整多套穿搭方案。

【你必须在回复末尾附加一个 JSON 代码块】用于更新客户画像，格式如下（只包含需要合并更新的字段，未提及的字段保持原样由服务端合并）：
\`\`\`profile
{"styleKeywords":["…"],"constraints":["…"],"goals":["…"],"lifestyle":"…","budgetHint":"…","bodyTypeGuess":"…","skinToneGuess":"…","notes":"本轮新增要点"}
\`\`\`
notes 写一句本轮最重要的新信息摘要（可覆盖上一轮）。`;
  }

  if (phase === "solutions") {
    return `${base}

【当前阶段：输出多套形象方案】
基于画像与对话，给出 **恰好 3 套** 不同方向的完整方案（要明显差异化：例如通勤知性 / 休闲松弛 / 社交亮眼 等），每套必须包含：发型、衣品、配饰、妆容、整体气质、避雷提醒。

【你必须在回复末尾附加两个 JSON 代码块】

1) 面向用户的简短总结（markdown 正文里也要写人话版本，JSON 用于结构化）：
\`\`\`solutions
[
  {
    "id": "look-1",
    "title": "方案名",
    "summary": "一句话卖点",
    "hair": "…",
    "outfit": "…",
    "accessories": "…",
    "makeup": "…",
    "vibe": "…",
    "avoid": "…"
  }
]
\`\`\`

2) 更新后的画像合并片段：
\`\`\`profile
{"styleKeywords":[],"constraints":[],"goals":[],"lifestyle":"","budgetHint":"","bodyTypeGuess":"","skinToneGuess":"","notes":""}
\`\`\`

正文里：先给简短导语，再按方案 1/2/3 分段描述，语气像在面对面咨询。`;
  }

  return `${base}

【当前阶段：根据用户反馈迭代】
用户可能对某一方案提出微调，或全盘推翻某些方向。你要：
1. 先复述你理解的变化点；
2. 给出调整后的 **3 套** 方案（仍用 solutions JSON，可保留或改写 id）；
3. 更新 profile JSON 反映新的稳定偏好。

上一轮方案 JSON：
${solutionsJson}

【你必须在回复末尾附加 solutions 与 profile 两个 JSON 代码块】（格式同方案阶段）。`;
}

export function emptyProfile(): UserProfile {
  return {
    styleKeywords: [],
    constraints: [],
    goals: [],
    notes: "",
  };
}

export function mergeProfile(
  base: UserProfile,
  patch: Partial<UserProfile>
): UserProfile {
  const uniq = (a: string[]) =>
    Array.from(new Set(a.map((s) => s.trim()).filter(Boolean)));
  return {
    ...base,
    ...patch,
    styleKeywords: patch.styleKeywords?.length
      ? uniq([...base.styleKeywords, ...patch.styleKeywords])
      : base.styleKeywords,
    constraints: patch.constraints?.length
      ? uniq([...base.constraints, ...patch.constraints])
      : base.constraints,
    goals: patch.goals?.length
      ? uniq([...base.goals, ...patch.goals])
      : base.goals,
    notes: patch.notes ?? base.notes,
  };
}

export function parseJsonBlocks(text: string): {
  profile?: Partial<UserProfile>;
  solutions?: LookSolution[];
} {
  const out: { profile?: Partial<UserProfile>; solutions?: LookSolution[] } =
    {};
  const profileMatch = text.match(/```profile\s*([\s\S]*?)```/i);
  const solutionsMatch = text.match(/```solutions\s*([\s\S]*?)```/i);
  if (profileMatch) {
    try {
      out.profile = JSON.parse(profileMatch[1].trim()) as Partial<UserProfile>;
    } catch {
      /* ignore */
    }
  }
  if (solutionsMatch) {
    try {
      const parsed = JSON.parse(solutionsMatch[1].trim());
      if (Array.isArray(parsed)) out.solutions = parsed as LookSolution[];
    } catch {
      /* ignore */
    }
  }
  return out;
}

export function stripJsonBlocks(text: string): string {
  return text
    .replace(/```profile\s*[\s\S]*?```/gi, "")
    .replace(/```solutions\s*[\s\S]*?```/gi, "")
    .trim();
}
