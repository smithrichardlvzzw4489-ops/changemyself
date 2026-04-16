"use client";

import { useCallback, useMemo, useState } from "react";
import type { ChatMessage, LookSolution, UserProfile } from "@/lib/types";
import { emptyProfile } from "@/lib/prompts";

type Phase = "intake" | "discovery" | "solutions" | "refine";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

async function fileToBase64(file: File): Promise<{ base64: string; mime: string }> {
  const buf = await file.arrayBuffer();
  const mime = file.type || "image/jpeg";
  const b64 = arrayBufferToBase64(buf);
  if (b64.length > 6_000_000) {
    throw new Error("图片过大，请压缩后重试（建议 2MB 以内）。");
  }
  return { base64: b64, mime };
}

/* eslint-disable @next/next/no-img-element */
export function MakeoverApp() {
  const [phase, setPhase] = useState<Phase>("intake");
  const [requirements, setRequirements] = useState("");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [userProfile, setUserProfile] = useState<UserProfile>(emptyProfile());
  const [solutions, setSolutions] = useState<LookSolution[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canStart = useMemo(() => {
    return requirements.trim().length >= 4 || !!imageBase64;
  }, [requirements, imageBase64]);

  const onPickImage = async (file: File | null) => {
    setError(null);
    if (!file) return;
    if (file.size > MAX_IMAGE_BYTES) {
      setError("图片请小于 4MB。");
      return;
    }
    try {
      const { base64, mime } = await fileToBase64(file);
      setImageBase64(base64);
      setImageMime(mime);
      setImagePreview(`data:${mime};base64,${base64}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取图片失败");
    }
  };

  const sendToApi = useCallback(
    async (opts: {
      nextMessages: ChatMessage[];
      apiPhase: "discovery" | "solutions" | "refine";
      nextSolutions?: LookSolution[] | null;
      refineHint?: string | null;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/stylist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phase: opts.apiPhase,
            requirements,
            imageBase64: imageBase64,
            imageMime: imageMime,
            messages: opts.nextMessages,
            userProfile,
            solutions: opts.nextSolutions ?? solutions,
            refineHint: opts.refineHint ?? null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "请求失败");
        setUserProfile(data.userProfile);
        if (data.solutions?.length) setSolutions(data.solutions);
        setMessages((prev) => [
          ...opts.nextMessages,
          { role: "assistant" as const, content: data.reply },
        ]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "网络错误");
      } finally {
        setLoading(false);
      }
    },
    [requirements, imageBase64, imageMime, userProfile, solutions]
  );

  const startDiscovery = async () => {
    if (!canStart) {
      setError("请至少写几句诉求，或上传一张全身照。");
      return;
    }
    setPhase("discovery");
    const intro =
      requirements.trim() ||
      "我希望根据全身照得到整体形象改造建议（发型、穿搭、配饰、妆容）。";
    const userMsg: ChatMessage = {
      role: "user",
      content: imageBase64
        ? `${intro}\n\n（已上传全身照，请先观察客观线索，再向我提问。）`
        : `${intro}\n\n（当前未上传照片，请先通过提问了解我的体型/风格/场景等信息。）`,
    };
    await sendToApi({
      nextMessages: [userMsg],
      apiPhase: "discovery",
    });
  };

  const sendUserMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    await sendToApi({
      nextMessages: next,
      apiPhase: phase === "refine" ? "refine" : "discovery",
    });
  };

  const generateSolutions = async () => {
    const next: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        content:
          "信息差不多了，请基于当前对话与画像，直接输出 3 套差异化完整形象方案（发型/衣品/配饰/妆容/气质/避雷），并按约定给出 JSON。",
      },
    ];
    setMessages(next);
    setPhase("solutions");
    await sendToApi({
      nextMessages: next,
      apiPhase: "solutions",
    });
    setPhase("refine");
  };

  const refineWithHint = async (hint: string) => {
    const next: ChatMessage[] = [
      ...messages,
      { role: "user", content: hint },
    ];
    setMessages(next);
    setPhase("refine");
    await sendToApi({
      nextMessages: next,
      apiPhase: "refine",
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-rose/90">
            Makeover Studio
          </p>
          <h1 className="font-display text-4xl font-semibold text-ink sm:text-5xl">
            美了吗
          </h1>
          <p className="mt-2 max-w-xl text-base text-ink/70">
            上传全身照、写下你的想法，AI 会先提问对齐生活方式与偏好，再给出多套可执行的形象方案；你可以不断反馈，画像会持续变清晰。
          </p>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-white/70 px-4 py-3 text-sm text-ink/60 shadow-soft backdrop-blur">
          <p>
            生产环境请配置{" "}
            <code className="rounded bg-mist px-1 py-0.5 text-xs text-ink/80">
              OPENAI_API_KEY
            </code>
            ；未配置时将使用内置演示回复。
          </p>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="space-y-6">
          {phase === "intake" && (
            <section className="rounded-3xl border border-ink/10 bg-white/80 p-6 shadow-soft backdrop-blur sm:p-8">
              <h2 className="font-display text-2xl text-ink">开始之前</h2>
              <p className="mt-2 text-sm text-ink/65">
                全身照越完整（站姿自然、光线均匀），发型与比例建议越稳；也可只填文字，顾问会通过提问补齐信息。
              </p>

              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium text-ink/80">
                    全身照
                  </label>
                  <label className="mt-2 flex h-52 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-ink/20 bg-mist/60 transition hover:border-clay/60 hover:bg-mist">
                    {imagePreview ? (
                      <img
                        src={imagePreview}
                        alt="预览"
                        className="max-h-48 max-w-full rounded-xl object-contain"
                      />
                    ) : (
                      <span className="text-sm text-ink/50">
                        点击或拖拽上传（≤4MB）
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        onPickImage(e.target.files?.[0] || null)
                      }
                    />
                  </label>
                  {imagePreview && (
                    <button
                      type="button"
                      className="mt-2 text-xs text-rose hover:underline"
                      onClick={() => {
                        setImagePreview(null);
                        setImageBase64(null);
                        setImageMime(null);
                      }}
                    >
                      移除照片
                    </button>
                  )}
                </div>
                <div>
                  <label className="text-sm font-medium text-ink/80">
                    个人要求
                  </label>
                  <textarea
                    className="mt-2 h-52 w-full resize-none rounded-2xl border border-ink/15 bg-white px-4 py-3 text-sm text-ink outline-none ring-clay/30 transition placeholder:text-ink/35 focus:ring-2"
                    placeholder="例：想从「学生感」过渡到职场可信感；偏冷白皮；不想染太浅；平时骑车通勤；预算单品 300–800 元……"
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                  />
                </div>
              </div>

              {error && (
                <p className="mt-4 rounded-xl bg-rose/10 px-4 py-2 text-sm text-rose">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={!canStart || loading}
                onClick={startDiscovery}
                className="mt-8 inline-flex items-center justify-center rounded-full bg-ink px-8 py-3 text-sm font-semibold text-mist shadow-soft transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? "连接顾问中…" : "开始 · AI 提问对齐"}
              </button>
            </section>
          )}

          {phase !== "intake" && (
            <section className="flex min-h-[420px] flex-col rounded-3xl border border-ink/10 bg-white/85 shadow-soft backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-5 py-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-widest text-ink/45">
                    对话
                  </p>
                  <p className="text-sm text-ink/70">
                    {phase === "discovery" && "探索：顾问在缩小风格与场景"}
                    {phase === "solutions" && "生成方案中…"}
                    {phase === "refine" && "迭代：根据你的反馈微调画像与方案"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={loading || messages.length < 2}
                    onClick={generateSolutions}
                    className="rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:border-clay/50 hover:bg-mist/80 disabled:opacity-40"
                  >
                    生成 3 套方案
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      setPhase("intake");
                      setMessages([]);
                      setSolutions(null);
                      setUserProfile(emptyProfile());
                    }}
                    className="rounded-full px-4 py-2 text-xs text-ink/55 hover:text-ink"
                  >
                    重新开始
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[85%] ${
                        m.role === "user"
                          ? "bg-ink text-mist"
                          : "bg-mist/90 text-ink/90"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  </div>
                ))}
                {loading && (
                  <p className="text-center text-xs text-ink/45">顾问思考中…</p>
                )}
              </div>

              <div className="border-t border-ink/10 p-4">
                {error && (
                  <p className="mb-3 rounded-xl bg-rose/10 px-3 py-2 text-xs text-rose">
                    {error}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    className="min-w-0 flex-1 rounded-full border border-ink/15 bg-white px-4 py-2.5 text-sm outline-none ring-clay/20 focus:ring-2"
                    placeholder="回答顾问的问题，或补充你的偏好…"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void sendUserMessage();
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={loading || !input.trim()}
                    onClick={() => void sendUserMessage()}
                    className="shrink-0 rounded-full bg-sage px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sage/90 disabled:opacity-40"
                  >
                    发送
                  </button>
                </div>
              </div>
            </section>
          )}

          {solutions && solutions.length > 0 && (
            <section className="rounded-3xl border border-ink/10 bg-white/80 p-6 shadow-soft backdrop-blur sm:p-8">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-display text-2xl text-ink">当前方案</h2>
                <p className="text-xs text-ink/50">
                  点击下方快捷反馈，或在对话里自由描述调整。
                </p>
              </div>
              <div className="mt-6 grid gap-5 md:grid-cols-3">
                {solutions.map((s) => (
                  <article
                    key={s.id}
                    className="flex flex-col rounded-2xl border border-ink/10 bg-mist/50 p-5"
                  >
                    <h3 className="font-display text-lg text-ink">{s.title}</h3>
                    <p className="mt-1 text-xs text-ink/55">{s.summary}</p>
                    <dl className="mt-4 space-y-2 text-xs text-ink/75">
                      <div>
                        <dt className="font-semibold text-ink/85">发型</dt>
                        <dd className="mt-0.5">{s.hair}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink/85">衣品</dt>
                        <dd className="mt-0.5">{s.outfit}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink/85">配饰</dt>
                        <dd className="mt-0.5">{s.accessories}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink/85">妆容</dt>
                        <dd className="mt-0.5">{s.makeup}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-ink/85">气质</dt>
                        <dd className="mt-0.5">{s.vibe}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-rose/90">避雷</dt>
                        <dd className="mt-0.5">{s.avoid}</dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        void refineWithHint(
                          `我更想以「${s.title}」为主轴微调：请保留其气质，但根据我的画像把发型维护成本降低一点，并把配色收紧到三个主色以内，重新输出三套方案。`
                        )
                      }
                      className="mt-4 rounded-full border border-ink/15 bg-white px-3 py-2 text-xs font-medium text-ink/80 transition hover:border-clay/60"
                    >
                      以此套为主微调
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </main>

        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <div className="rounded-3xl border border-ink/10 bg-white/80 p-5 shadow-soft backdrop-blur">
            <h3 className="font-display text-lg text-ink">客户画像</h3>
            <p className="mt-1 text-xs text-ink/50">
              随对话与方案迭代自动合并；用于顾问内部一致性与后续微调。
            </p>
            <dl className="mt-4 space-y-3 text-xs text-ink/75">
              <div>
                <dt className="font-semibold text-ink">关键词</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {userProfile.styleKeywords?.length ? (
                    userProfile.styleKeywords.map((k) => (
                      <span
                        key={k}
                        className="rounded-full bg-mist px-2 py-0.5 text-[11px]"
                      >
                        {k}
                      </span>
                    ))
                  ) : (
                    <span className="text-ink/40">暂无</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">目标</dt>
                <dd className="mt-1">
                  {userProfile.goals?.join("、") || "—"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">禁忌 / 约束</dt>
                <dd className="mt-1">
                  {userProfile.constraints?.join("；") || "—"}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">场景 / 预算</dt>
                <dd className="mt-1">
                  {(userProfile.lifestyle || "—") +
                    " · " +
                    (userProfile.budgetHint || "—")}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-ink">备注</dt>
                <dd className="mt-1 whitespace-pre-wrap text-ink/65">
                  {userProfile.notes || "—"}
                </dd>
              </div>
            </dl>
          </div>

          {imagePreview && (
            <div className="overflow-hidden rounded-3xl border border-ink/10 bg-white/80 shadow-soft">
              <img
                src={imagePreview}
                alt="用户参考照"
                className="max-h-64 w-full object-cover object-top"
              />
            </div>
          )}
        </aside>
      </div>

      <footer className="mt-16 border-t border-ink/10 pt-6 text-center text-xs text-ink/45">
        演示项目：不上传真实敏感信息；涉及医疗整形问题请咨询专业人士。
      </footer>
    </div>
  );
}
