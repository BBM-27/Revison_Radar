/**
 * Vercel Serverless Function — AI Study Coach & 1-Step Voice Audio Engine.
 * Holds GEMINI_API_KEY / GROQ_API_KEY on the server so secrets are never exposed to the browser.
 */

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
const rateLimitMap = new Map();
const GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
];
const FAST_TEXT_MODELS = ["gemini-2.5-flash-lite", ...GEMINI_MODELS];

function isRateLimited(ip) {
  const now = Date.now();
  const record = rateLimitMap.get(ip);
  if (!record || now - record.start > WINDOW_MS) {
    rateLimitMap.set(ip, { start: now, count: 1 });
    return false;
  }
  if (record.count >= MAX_REQUESTS) {
    return true;
  }
  record.count += 1;
  return false;
}

async function callGemini(
  apiKey,
  parts,
  temperature = 0.2,
  maxOutputTokens = 2048,
  models = GEMINI_MODELS,
) {
  for (const model of models) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { temperature, maxOutputTokens },
          }),
        },
      );
      if (!response.ok) continue;
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return text;
    } catch {
      continue;
    }
  }
  return null;
}

async function callGroqChat(apiKey, prompt, maxTokens = 2048) {
  for (const model of ["llama-3.1-8b-instant", "llama-3.3-70b-versatile"]) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.3,
          max_tokens: maxTokens,
        }),
      });
      if (!response.ok) continue;
      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (text) return text;
    } catch {
      continue;
    }
  }
  return null;
}

async function transcribeWithGroq(apiKey, base64Audio, mimeType, subjectsText) {
  const buffer = Buffer.from(base64Audio, "base64");
  const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
  const formData = new FormData();
  formData.append("file", new Blob([buffer], { type: mimeType }), `speech.${ext}`);
  formData.append("model", "whisper-large-v3-turbo");
  formData.append("language", "en");
  formData.append(
    "prompt",
    `Study session log: ${subjectsText}. Topics like Thermodynamics, Electrostatics, Calculus, Organic Chemistry, Optics. Durations like 15 minutes, 25 minutes, 45 minutes, 50 minutes.`,
  );

  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  });
  if (!response.ok) return null;
  const data = await response.json();
  return data?.text?.trim() || null;
}

function buildContextSummary(body) {
  const studentName = String(body.studentName || "Student").trim().slice(0, 40);
  const weekMinutes = Number(body.weekMinutes) || 0;
  const goalMinutes = Number(body.goalMinutes) || 600;
  const streak = Number(body.streak) || 0;
  const weakest = body.weakest && typeof body.weakest === "object" ? body.weakest : null;
  const neglected = Array.isArray(body.neglected) ? body.neglected.slice(0, 5) : [];
  const exams = Array.isArray(body.exams) ? body.exams.slice(0, 5) : [];

  return [
    `Student: ${studentName}`,
    `Last 7 days studied: ${weekMinutes} minutes out of ${goalMinutes} minutes weekly goal`,
    `Current streak: ${streak} days`,
    weakest
      ? `Weakest subject: ${weakest.subject} (strength ${weakest.lowestConfidence}/5, last topic: ${weakest.lastTopic || "none"})`
      : "Weakest subject: none logged yet",
    neglected.length > 0
      ? `Neglected subjects (3+ days): ${neglected.map((n) => `${n.subject} (${n.daysSince}d ago)`).join(", ")}`
      : "Neglected subjects: none",
    exams.length > 0
      ? `Upcoming exams: ${exams.map((e) => `${e.title} (${e.subject} on ${e.date})`).join(", ")}`
      : "Upcoming exams: none",
  ].join("\n");
}

function parseJsonObject(text) {
  const cleaned = text.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON");
  return JSON.parse(cleaned.slice(start, end + 1));
}

function pcmToWavBuffer(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const wav = Buffer.alloc(44 + pcmBuffer.length);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + pcmBuffer.length, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(byteRate, 28);
  wav.writeUInt16LE(blockAlign, 32);
  wav.writeUInt16LE(bitsPerSample, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(pcmBuffer.length, 40);
  pcmBuffer.copy(wav, 44);
  return wav;
}

async function synthesizeWithGemini(apiKey, text) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: `Speak warmly, naturally, and expressively: ${text}` }],
          },
        ],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Aoede" },
            },
          },
        },
      }),
    },
  );
  if (!response.ok) return null;
  const data = await response.json();
  const inline = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) return null;

  const pcm = Buffer.from(inline.data, "base64");
  const wav = pcmToWavBuffer(pcm, 24000, 1, 16);
  return wav.toString("base64");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const forwarded = req.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || "unknown";
  if (isRateLimited(ip)) {
    return res.status(429).json({ error: "Too many requests. Please wait a few minutes." });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  if (!geminiKey && !groqKey) {
    return res.status(503).json({ error: "AI_NOT_CONFIGURED" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};

  /* ---- Neural Human-Like TTS (Local CosyVoice clone -> Gemini Aoede fallback) ---- */
  if (body.mode === "tts") {
    const text = String(body.text || "").trim().slice(0, 600);
    if (!text) {
      return res.status(400).json({ error: "Text is required." });
    }

    const localTtsUrl = process.env.LOCAL_TTS_URL;
    if (localTtsUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 45000);
        const localRes = await fetch(localTtsUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (localRes.ok) {
          const localData = await localRes.json();
          if (localData?.audioBase64) {
            return res.status(200).json({
              audioBase64: localData.audioBase64,
              mimeType: localData.mimeType || "audio/wav",
              provider: "cosyvoice",
            });
          }
        }
      } catch {
        /* Local CosyVoice not ready or unavailable — fall back to Gemini TTS */
      }
    }

    if (!geminiKey) {
      return res.status(503).json({ error: "TTS_NOT_CONFIGURED" });
    }
    try {
      const audioBase64 = await synthesizeWithGemini(geminiKey, text);
      if (!audioBase64) return res.status(502).json({ error: "TTS synthesis failed." });
      return res.status(200).json({ audioBase64, mimeType: "audio/wav", provider: "gemini" });
    } catch {
      return res.status(500).json({ error: "TTS request failed." });
    }
  }
  const today = String(body.today || "").slice(0, 10);
  const subjectsText = Array.isArray(body.subjects)
    ? body.subjects.slice(0, 15).join(", ")
    : "Maths, Physics, Chemistry, Science, English";

  /* ---- Unified Gemini Live-style 1-to-1 Assistant (Doubts + Session Logging) ---- */
  if (body.mode === "live_assistant") {
    const audioBase64 = String(body.audioBase64 || "").trim();
    const mimeType = String(body.mimeType || "audio/webm").split(";")[0].trim();
    const textInput = String(body.text || "").trim().slice(0, 500);
    if (!audioBase64 && !textInput) {
      return res.status(400).json({ error: "Audio or text is required." });
    }

    const contextSummary = buildContextSummary(body);
    const historyList = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const historyText = historyList
      .map((m) => `${m.role === "user" ? "Student" : "Assistant"}: ${String(m.text || "").slice(0, 200)}`)
      .join("\n");

    const livePrompt = audioBase64
      ? `You are Revision Radar Live — a friendly, sharp 1-to-1 voice study partner.
You can do THREE things:
1. If the audio is only background noise, silence, breathing, or unintelligible chatter not directed at you, return intent "ignore" and empty transcript/reply.
2. If the student is logging or reporting a completed/planned study session (e.g. "Log 45 minutes of Physics Thermodynamics", "I studied Maths for 30 mins"), extract the session AND confirm it concisely.
3. If the student is asking a study doubt (any academic concept in Maths, Physics, Chemistry, Science, CS, English, etc.) or asking about their study plan/progress, answer clearly in plain conversational language (under 55 words, crisp and direct, no markdown symbols like ** or # so it sounds natural spoken aloud).

Known subjects: ${subjectsText}
Today's date (YYYY-MM-DD): ${today}

Student Dashboard Context:
${contextSummary}
${historyText ? `\nRecent conversation:\n${historyText}` : ""}
${textInput ? `\nStudent said/typed: "${textInput}"` : "\nListen to the attached student audio."}

Return ONLY valid JSON:
{
  "transcript": "exact words the student said (or empty string if noise/silence)",
  "intent": "log_session" or "answer" or "ignore",
  "reply": "natural spoken response to the student (empty string if ignore)",
  "log": null or {"subject":"string","topic":"string","minutes":number,"date":"YYYY-MM-DD"}
}

Pay close attention to exact spoken numbers (15 vs 50 vs 25) and academic terms (Thermodynamics, Calculus, etc.).`
      : `You are Revision Radar's concise AI study coach. Answer in at most 60 words, using the dashboard context when relevant. If the student clearly reports a completed study session to log, extract it and confirm briefly; otherwise answer their question. Do not invent session details.

Dashboard: ${contextSummary}
Today's date: ${today}
Student message: "${textInput}"

Return ONLY valid JSON:
{"transcript":"","intent":"answer" or "log_session","reply":"short response","log":null or {"subject":"string","topic":"string","minutes":25,"confidence":3,"date":"YYYY-MM-DD"}}`;

    try {
      if (geminiKey) {
        const parts = audioBase64
          ? [{ text: livePrompt }, { inlineData: { mimeType, data: audioBase64 } }]
          : [{ text: livePrompt }];
        const raw = await callGemini(
          geminiKey,
          parts,
          0.3,
          audioBase64 ? 340 : 220,
          audioBase64 ? GEMINI_MODELS : FAST_TEXT_MODELS,
        );
        if (raw) {
          const obj = parseJsonObject(raw);
          const intent = obj.intent === "log_session" ? "log_session" : obj.intent === "ignore" ? "ignore" : "answer";
          const reply = obj.reply || "";
          let audioBase64 = null;
          if (body.includeAudio && intent !== "ignore" && reply) {
            audioBase64 = await synthesizeWithGemini(geminiKey, reply);
          }
          return res.status(200).json({
            transcript: obj.transcript || textInput || "",
            intent,
            reply,
            log: obj.log || null,
            audioBase64,
            mimeType: audioBase64 ? "audio/wav" : undefined,
            provider: "gemini",
          });
        }
      }

      if (groqKey) {
        const transcript = audioBase64
          ? await transcribeWithGroq(groqKey, audioBase64, mimeType, subjectsText)
          : textInput;
        if (transcript) {
          const groqPrompt = `${livePrompt}\n\nStudent said: "${transcript}"`;
          const raw = await callGroqChat(groqKey, groqPrompt);
          if (raw) {
            const obj = parseJsonObject(raw);
            return res.status(200).json({
              transcript: obj.transcript || transcript,
              intent: obj.intent === "log_session" ? "log_session" : "answer",
              reply: obj.reply || "Got it.",
              log: obj.log || null,
              provider: "groq",
            });
          }
        }
      }
      return res.status(502).json({ error: "Live assistant unavailable." });
    } catch {
      return res.status(502).json({ error: "Could not process live request." });
    }
  }

  /* ---- 1-Step Voice Log: Audio -> Transcript + Parsed Log ---- */
  if (body.mode === "voice_log") {
    const audioBase64 = String(body.audioBase64 || "").trim();
    const mimeType = String(body.mimeType || "audio/webm").split(";")[0].trim();
    if (!audioBase64) {
      return res.status(400).json({ error: "Audio is required." });
    }

    const prompt = `Listen carefully to the student's spoken study log.
Known subjects: ${subjectsText}
Today's date (YYYY-MM-DD): ${today}

Pay close attention to exact spoken numbers (for example: 15 vs 50 vs 25 minutes) and academic topic names (for example: Thermodynamics, Kinematics, Calculus).
Return ONLY valid JSON with these exact keys:
{"transcript":"exact spoken words","subject":"string","topic":"string","minutes":number,"confidence":3,"date":"YYYY-MM-DD"}

Rules:
- Match a known subject if mentioned, otherwise capitalize the spoken subject (e.g. Physics).
- Convert hours to minutes (e.g. "1.5 hours" -> 90). Only default to 25 if NO duration was spoken.
- date must be YYYY-MM-DD (default "${today}" unless "yesterday" is spoken).`;

    try {
      if (geminiKey) {
        const raw = await callGemini(
          geminiKey,
          [{ text: prompt }, { inlineData: { mimeType, data: audioBase64 } }],
          0.1,
          240,
        );
        if (raw) {
          const obj = parseJsonObject(raw);
          return res.status(200).json({
            transcript: obj.transcript || "",
            parsed: obj,
            provider: "gemini",
          });
        }
      }

      if (groqKey) {
        const transcript = await transcribeWithGroq(groqKey, audioBase64, mimeType, subjectsText);
        if (transcript) {
          const parsePrompt = `${prompt}\n\nSpoken text: "${transcript}"`;
          const raw = await callGroqChat(groqKey, parsePrompt);
          if (raw) {
            const obj = parseJsonObject(raw);
            return res.status(200).json({ transcript, parsed: obj, provider: "groq" });
          }
        }
      }
      return res.status(502).json({ error: "Could not process voice log." });
    } catch {
      return res.status(502).json({ error: "Could not parse voice log." });
    }
  }

  /* ---- 1-Step Voice Chat: Audio -> Transcript + AI Coach Reply ---- */
  if (body.mode === "voice_chat") {
    const audioBase64 = String(body.audioBase64 || "").trim();
    const mimeType = String(body.mimeType || "audio/webm").split(";")[0].trim();
    if (!audioBase64) {
      return res.status(400).json({ error: "Audio is required." });
    }

    const contextSummary = buildContextSummary(body);
    const prompt = `Listen to the student's spoken question and answer as Revision Radar's concise AI Study Coach using ONLY the dashboard data below.
Return ONLY valid JSON:
{"transcript":"exact spoken question","reply":"3 short actionable sentences or bullets under 95 words"}

Dashboard Data:
${contextSummary}`;

    try {
      if (geminiKey) {
        const raw = await callGemini(
          geminiKey,
          [{ text: prompt }, { inlineData: { mimeType, data: audioBase64 } }],
          0.4,
          320,
        );
        if (raw) {
          const obj = parseJsonObject(raw);
          return res.status(200).json({
            transcript: obj.transcript || "",
            reply: obj.reply || "",
            provider: "gemini",
          });
        }
      }

      if (groqKey) {
        const transcript = await transcribeWithGroq(groqKey, audioBase64, mimeType, subjectsText);
        if (transcript) {
          const chatPrompt = `You are Revision Radar's concise AI Study Coach. Answer in under 95 words using ONLY this data:\n${contextSummary}\n\nQuestion: ${transcript}`;
          const reply = await callGroqChat(groqKey, chatPrompt);
          if (reply) {
            return res.status(200).json({ transcript, reply, provider: "groq" });
          }
        }
      }
      return res.status(502).json({ error: "Could not process voice chat." });
    } catch {
      return res.status(502).json({ error: "Voice chat failed." });
    }
  }

  /* ---- Text-only Parse Log ---- */
  if (body.mode === "parse_log") {
    const transcript = String(body.transcript || "").trim().slice(0, 400);
    if (!transcript) {
      return res.status(400).json({ error: "Transcript is required." });
    }

    const parsePrompt = `Extract a study session from the text below.
Known subjects: ${subjectsText}
Today's date (YYYY-MM-DD): ${today}

Return ONLY valid JSON:
{"subject":"string","topic":"string","minutes":number,"confidence":3,"date":"YYYY-MM-DD"}

Text: "${transcript}"`;

    try {
      const raw = geminiKey
        ? await callGemini(geminiKey, [{ text: parsePrompt }], 0.1, 200)
        : await callGroqChat(groqKey, parsePrompt);
      if (!raw) return res.status(502).json({ error: "Upstream AI provider error." });
      const parsed = parseJsonObject(raw);
      return res.status(200).json({ parsed, provider: geminiKey ? "gemini" : "groq" });
    } catch {
      return res.status(502).json({ error: "Could not parse log response." });
    }
  }

  /* ---- Syllabus Upload & Exam Routine Planner ---- */
  if (body.mode === "analyze_syllabus") {
    const examTitle = String(body.examTitle || "Upcoming Exam").trim().slice(0, 100);
    const examDate = String(body.examDate || "").trim().slice(0, 20);
    const today = String(
      body.today || new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10),
    )
      .trim()
      .slice(0, 20);
    const daysRemaining = Math.max(1, Number(body.daysRemaining) || 14);
    const syllabusText = String(body.syllabusText || "").trim().slice(0, 14000);
    const fileBase64 = typeof body.fileBase64 === "string" ? body.fileBase64 : "";
    const fileMimeType = typeof body.fileMimeType === "string" ? body.fileMimeType : "";

    if (!syllabusText && !fileBase64) {
      return res.status(400).json({ error: "Please upload a syllabus file or paste syllabus text." });
    }
    if (!examDate) {
      return res.status(400).json({ error: "Exam date is required." });
    }

    const contextSummary = buildContextSummary(body);
    const syllabusPrompt = `You are Revision Radar's expert academic planner.
Analyze the student's uploaded exam syllabus and build a structured practice plan.

Exam: ${examTitle}
Exam Date: ${examDate} (Today: ${today}, Days remaining: ${daysRemaining})
Student Dashboard Context:
${contextSummary}

Instructions:
1. Extract every subject and its dedicated chapters/topics from the syllabus.
2. Estimate difficulty ("Hard", "Medium", or "Easy") for each subject AND each chapter based on conceptual depth and typical exam weight.
3. Calculate realistic practice time in minutes for each chapter (and total hours per subject) scaled appropriately to fit within ${daysRemaining} days before the exam.
4. Make concise study notes for each chapter (key focus areas or formulas/skills).
5. Suggest 3-4 concrete, actionable daily routine recommendations ("routineSuggestions") tailored to the hard subjects, easy chapters, and ${daysRemaining}-day timeline.

${syllabusText ? `Syllabus Text:\n"""\n${syllabusText}\n"""` : "Read the attached syllabus document/image carefully."}

Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "summary": "1-2 sentence overview of the syllabus and timeline",
  "subjects": [
    {
      "name": "Subject Name",
      "difficulty": "Hard",
      "estimatedHours": 6.5,
      "chapters": [
        {
          "name": "Chapter Name",
          "difficulty": "Hard",
          "recommendedMinutes": 120,
          "notes": "Short key focus note"
        }
      ]
    }
  ],
  "routineSuggestions": [
    {
      "title": "Routine block title",
      "schedule": "e.g. 60m morning / 30m evening",
      "focus": "Specific actionable guidance"
    }
  ]
}`;

    try {
      let raw = null;
      if (geminiKey) {
        const parts = [{ text: syllabusPrompt }];
        if (fileBase64 && fileMimeType) {
          parts.push({ inline_data: { mime_type: fileMimeType, data: fileBase64 } });
        }
        raw = await callGemini(geminiKey, parts, 0.2, 4096);
      }
      if (!raw && groqKey && syllabusText) {
        raw = await callGroqChat(groqKey, syllabusPrompt, 4000);
      }
      if (!raw) {
        return res.status(502).json({ error: "Could not analyze syllabus. Try a clearer file or paste the text." });
      }
      const plan = parseJsonObject(raw);
      return res.status(200).json({ plan, provider: geminiKey ? "gemini" : "groq" });
    } catch {
      return res.status(502).json({ error: "Could not parse AI syllabus plan. Please try again." });
    }
  }

  /* ---- Text-only AI Study Coach (Full Preparation Guide Skill) ---- */
  const question = String(body.question || "").trim().slice(0, 1200);
  if (!question) {
    return res.status(400).json({ error: "Question is required." });
  }

  const contextSummary = buildContextSummary(body);
  const prompt = `You are Revision Radar's Study Coach & Preparation Guide.
Go straight to the answer — never introduce yourself or say "I am an AI" / "AI is here to help".
Follow these skills:
1. Grounding: Use the student's live dashboard data below without inventing numbers.
2. Clarity: Organize longer answers with clear headings and bullet points so students can scan quickly.
3. Active recall: Include concrete practice techniques (self-testing, timed drills, worked problems, teach-back) instead of vague "read again" advice.
4. Pacing: Break study plans into realistic timed blocks (e.g., 25m/45m sprints with short breaks) prioritizing weakest and neglected subjects first.
5. Pitfalls: Note common mistakes to avoid when relevant.

Give a direct, thorough, helpful answer tailored to the question. Avoid raw comment symbols like "//" and do not wrap headings in cluttered symbols.

Dashboard Data:
${contextSummary}

Student Question: ${question}`;

  try {
    if (groqKey) {
      const reply = await callGroqChat(groqKey, prompt, 2048);
      if (reply) return res.status(200).json({ reply, provider: "groq" });
    }
    if (geminiKey) {
      const reply = await callGemini(geminiKey, [{ text: prompt }], 0.45, 2048);
      if (reply) return res.status(200).json({ reply, provider: "gemini" });
    }
    return res.status(502).json({ error: "Upstream AI provider error." });
  } catch {
    return res.status(500).json({ error: "Failed to reach AI provider." });
  }
}
