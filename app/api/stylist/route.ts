import { NextResponse } from "next/server";
import {
  buildSystemPrompt,
  mergeProfile,
  parseJsonBlocks,
  stripJsonBlocks,
  emptyProfile,
} from "@/lib/prompts";
import type { ChatMessage, StylistRequest, StylistResponse } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_MODEL = "gpt-4o-mini";

type OpenAIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } };

async function callOpenAI(params: {
  system: string;
  messages: ChatMessage[];
  imageBase64?: string | null;
  imageMime?: string | null;
}): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  const base =
    process.env.OPENAI_BASE_URL?.replace(/\/$/, "") ||
    "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;

  if (!key) {
    return mockAssistant(params);
  }

  const apiMessages: { role: "user" | "assistant" | "system"; content: string | OpenAIContentPart[] }[] =
    [{ role: "system", content: params.system }];

  const firstUserIndex = params.messages.findIndex((m) => m.role === "user");
  for (let i = 0; i < params.messages.length; i++) {
    const m = params.messages[i];
    if (m.role === "system") continue;
    if (
      m.role === "user" &&
      params.imageBase64 &&
      i === firstUserIndex
    ) {
      const mime = params.imageMime || "image/jpeg";
      const url = `data:${mime};base64,${params.imageBase64}`;
      const parts: OpenAIContentPart[] = [
        { type: "text", text: m.content || "（见附图全身照）" },
        { type: "image_url", image_url: { url, detail: "low" } },
      ];
      apiMessages.push({ role: "user", content: parts });
      continue;
    }
    apiMessages.push({ role: m.role, content: m.content });
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      messages: apiMessages,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI error ${res.status}: ${errText.slice(0, 500)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error("Empty model response");
  return text;
}

function mockAssistant(params: {
  system: string;
  messages: ChatMessage[];
}): string {
  const lastUser =
    [...params.messages].reverse().find((m) => m.role === "user")?.content ||
    "";
  const discovery = lastUser.length < 80;
  if (discovery || params.system.includes("探索提问")) {
    return `先和你对齐一下方向：我会根据你的全身照和文字诉求，帮你做发型、衣品、配饰和妆容的整体规划。

1. 你更常出现的场景是通勤、约会聚会，还是校园/自由职业为主？
2. 有没有_reference_风格（例如极简、法式、街头、老钱静奢）让你一眼心动？
3. 每月在「发型+服饰」上可接受的大致预算是？

\`\`\`profile
{"styleKeywords":["待补充"],"constraints":[],"goals":["整体形象升级"],"lifestyle":"待确认","budgetHint":"待确认","notes":"等待用户补充场景、风格与预算"}
\`\`\``;
  }
  return `下面给你 **3 套** 差异化方案，你可以告诉我更偏向哪一套，或混搭元素。

## 方案一：通勤知性
干练低维护发型 + 中性色套装叠穿，配饰克制，妆容清透。

## 方案二：周末松弛
层次剪发或扎发 + 宽松针织与牛仔，帆布/皮革托特，裸妆感。

## 方案三：社交亮眼
纹理感造型 + 一件 statement 单品（裙/外套）+ 金属点缀，唇色略强调。

\`\`\`solutions
[
  {
    "id": "look-1",
    "title": "通勤知性",
    "summary": "低饱和、利落、耐看",
    "hair": "锁骨发或低层次长发，深/中棕，侧分或微刘海；每周一次造型乳打理毛躁。",
    "outfit": "燕麦、灰、藏青为主；衬衫+西装裤/半裙；一件质感大衣。",
    "accessories": "小耳钉、细腕表、托特或腋下包。",
    "makeup": "轻薄底妆+眉毛清晰+豆沙唇。",
    "vibe": "可靠、专业、温柔有边界。",
    "avoid": "过多Logo、过于紧身或过于休闲的运动鞋通勤混搭。"
  },
  {
    "id": "look-2",
    "title": "周末松弛",
    "summary": "舒适但有型",
    "hair": "低马尾/鲨鱼夹；或自然卷护理（弹力素）。",
    "outfit": "针织开衫、直筒牛仔、白T叠穿；低饱和大地色。",
    "accessories": "帆布袋/软皮大包、棒球帽可选。",
    "makeup": "防晒+润色+腮红，唇蜜。",
    "vibe": "轻松、亲和、生活感。",
    "avoid": "全身松垮无腰线；避免过多破洞。"
  },
  {
    "id": "look-3",
    "title": "社交亮眼",
    "summary": "有记忆点但不浮夸",
    "hair": "侧分波浪或半扎发；可用发蜡抓纹理。",
    "outfit": "一件亮色/特殊材质单品，其余基础款压住。",
    "accessories": "耳环/项链二选一强调；小包+跟鞋或厚底乐福。",
    "makeup": "强调唇或眼之一；其余保持干净。",
    "vibe": "自信、精致、适度张扬。",
    "avoid": "全身重点过多；配饰互相抢戏。"
  }
]
\`\`\`

\`\`\`profile
{"styleKeywords":["通勤","松弛","社交"],"constraints":[],"goals":["三套方向供选择"],"notes":"演示模式：未连接真实模型，配置 OPENAI_API_KEY 可获得个性化结果"}
\`\`\``;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as StylistRequest;
    const phase = body.phase;
    const requirements = body.requirements?.trim() || "";
    const profile = body.userProfile || emptyProfile();
    const messages = (body.messages || []).filter((m) => m.role !== "system");
    const solutions = body.solutions ?? null;

    const system = buildSystemPrompt(phase, requirements, profile, solutions);

    const raw = await callOpenAI({
      system,
      messages,
      imageBase64: body.imageBase64,
      imageMime: body.imageMime,
    });

    const { profile: patch, solutions: parsedSolutions } = parseJsonBlocks(raw);
    const merged = patch ? mergeProfile(profile, patch) : profile;
    const reply = stripJsonBlocks(raw);
    const nextSolutions =
      phase === "discovery" ? null : parsedSolutions ?? solutions ?? null;

    const payload: StylistResponse = {
      reply: reply || "（模型未返回可读文本）",
      userProfile: merged,
      solutions: nextSolutions,
      suggestedNextPhase:
        phase === "discovery"
          ? "discovery"
          : phase === "solutions"
            ? "refine"
            : "refine",
    };

    return NextResponse.json(payload);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
