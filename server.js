// =====================================================================
// خادم "اعرف نباتك" — Express + MediaWiki API (ويكيبيديا العربية)
// =====================================================================
// يوفر مسارًا واحدًا: GET /api/plant-search?q=<اسم النبتة>
// يبحث أولًا في قاعدة البيانات المحلية PLANTS_DB، ثم في ذاكرة التخزين
// المؤقت، ثم يبحث حيًا عبر MediaWiki API لويكيبيديا العربية إذا تعذر
// إيجاد تطابق محلي. لا يخترع أي حقل: إن تعذر استخراج معلومة تُترك null
// وتعرضها الواجهة كـ "لم يتم العثور عليها" بدل بيانات وهمية.
// =====================================================================

try { require("dotenv").config(); } catch (_) { /* dotenv اختياري؛ يمكن ضبط المتغيرات مباشرة في البيئة */ }

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------
// إعدادات Gemini — اختيارية. إن لم يوجد GEMINI_API_KEY يعمل الموقع تمامًا
// كما السابق بالاستخراج الاستدلالي بالكلمات المفتاحية فقط
// ---------------------------------------------------------------------
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_TIMEOUT_MS = 15000;

app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------
// قاعدة البيانات المحلية (نسخة الخادم) — موسّعة بسهولة بإضافة عناصر جديدة
// ---------------------------------------------------------------------
const PLANTS_DB = [
  {
    names: ["زيتون", "شجرة الزيتون", "الزيتون"],
    displayName: "الزيتون",
    scientific: "Olea europaea",
    definition:
      "الزيتون شجرة دائمة الخضرة معمّرة تنتمي للفصيلة الزيتونية، وتُعد من أكثر الأشجار ارتباطًا بهوية بلاد الشام وحوض البحر المتوسط. تُقطف ثمارها في الخريف وتُعصر لإنتاج زيت الزيتون البكر، أو تُخلّل خضراء وسوداء لتكون طبقًا أساسيًا على المائدة.",
    origin:
      "موطنها الأصلي هو حوض البحر المتوسط وبلاد الشام ومناطق من شمال أفريقيا وغرب آسيا، حيث استُؤنست منذ آلاف السنين.",
    plantingTime:
      "أفضل وقت لغرس الشتلات هو أواخر الشتاء وبداية الربيع (فبراير-أبريل)، أو الخريف (أكتوبر-نوفمبر) في المناطق المعتدلة.",
    care: [
      "ري معتدل وغير متكرر؛ الشجرة تتحمل الجفاف جيدًا بعد التأسيس",
      "تحتاج إلى موقع مشمس بالكامل طوال اليوم",
      "تناسبها التربة جيدة الصرف حتى لو كانت صخرية أو فقيرة",
      "تسميد خفيف بالكمبوست في بداية الربيع",
      "تقليم سنوي خفيف بعد الحصاد لتهوية قلب الشجرة"
    ],
    wikiSlug: "زيتون"
  },
  {
    names: ["فول", "الفول", "فول بلدي"],
    displayName: "الفول",
    scientific: "Vicia faba",
    definition:
      "الفول نبات بقولي حولي يُزرع من أجل بذوره الغنية بالبروتين، ويُستهلك طازجًا أو مجففًا، ويُعد من أقدم المحاصيل الغذائية في المنطقة.",
    origin: "يعود أصله إلى غرب آسيا وشرق البحر المتوسط، ويُعد من أقدم النباتات التي استأنسها الإنسان.",
    plantingTime: "يُزرع في فصل الخريف (أواخر أكتوبر إلى منتصف نوفمبر) ليُحصد في أواخر الشتاء وبداية الربيع.",
    care: [
      "ري منتظم خاصة في فترة التزهير وتكوّن القرون",
      "يفضّل أشعة الشمس الكاملة أو نصف الظل الخفيف",
      "تربة طينية أو طميية جيدة الصرف وغنية بالمادة العضوية",
      "لا يحتاج تسميدًا نيتروجينيًا كثيرًا لأنه يثبّت النيتروجين في التربة"
    ],
    wikiSlug: "فول"
  },
  {
    names: ["قمح", "القمح", "حنطة"],
    displayName: "القمح",
    scientific: "Triticum",
    definition:
      "القمح نجيلي حولي من أهم محاصيل الحبوب في العالم، تُطحن بذوره لإنتاج الدقيق المستخدم في الخبز والمعجنات.",
    origin: "يعود أصله إلى منطقة الهلال الخصيب في الشرق الأوسط، حيث استُؤنس لأول مرة قبل آلاف السنين.",
    plantingTime: "يُزرع في الخريف (نوفمبر-ديسمبر) اعتمادًا على أمطار الشتاء، ويُحصد في أواخر الربيع.",
    care: [
      "يعتمد بشكل أساسي على مياه الأمطار مع ري تكميلي عند الحاجة",
      "يحتاج شمسًا كاملة طوال فترة النمو",
      "تربة عميقة جيدة الصرف ومتوسطة الخصوبة",
      "تسميد خفيف بالفوسفات والنيتروجين عند الزراعة"
    ],
    wikiSlug: "قمح"
  },
  {
    names: ["زعتر", "الزعتر", "صعتر"],
    displayName: "الزعتر",
    scientific: "Thymus / Origanum syriacum",
    definition:
      "الزعتر نبات عشبي عطري معمّر، تُستخدم أوراقه طازجة أو مجففة كتوابل، وله استخدامات شعبية لتخفيف السعال وتحسين الهضم.",
    origin: "موطنه الأصلي منطقة شرق البحر المتوسط وبلاد الشام، وينمو برّيًا في الجبال والمناطق الصخرية.",
    plantingTime: "يُفضَّل الغرس في الربيع (مارس-أبريل) بعد انتهاء موجات الصقيع.",
    care: [
      "ري خفيف ومتباعد؛ يتحمل الجفاف ولا يحب الرطوبة الزائدة",
      "يحتاج شمسًا كاملة لإنتاج أفضل نكهة وزيوت عطرية",
      "تربة خفيفة جيدة الصرف، يفضّل الكلسية أو الصخرية",
      "تسميد خفيف جدًا أو بلا تسميد"
    ],
    wikiSlug: "زعتر"
  },
  {
    names: ["ليمون", "شجرة الليمون", "الليمون"],
    displayName: "الليمون",
    scientific: "Citrus limon",
    definition:
      "الليمون شجرة حمضيات دائمة الخضرة تنتج ثمارًا حامضة غنية بفيتامين سي، تُستخدم في الطبخ والعصائر ومنتجات التجميل الطبيعية.",
    origin: "يعود أصله إلى جنوب شرق آسيا، وانتشرت زراعته في حوض البحر المتوسط منذ قرون.",
    plantingTime: "أفضل وقت للغرس هو الربيع (مارس-مايو) بعد زوال خطر الصقيع.",
    care: [
      "ري منتظم مع تجنّب تجمّع الماء حول الجذور",
      "تحتاج شمسًا كاملة ومكانًا محميًا من الرياح الباردة",
      "تربة جيدة الصرف وخفيفة الحموضة",
      "تسميد دوري بسماد غني بالنيتروجين خلال موسم النمو"
    ],
    wikiSlug: "ليمون"
  },
  {
    names: ["نعناع", "النعناع", "نعنع"],
    displayName: "النعناع",
    scientific: "Mentha",
    definition:
      "النعناع عشب عطري معمّر سريع الانتشار، يُستخدم طازجًا أو مجففًا في الشاي والسلطات، ومعروف برائحته المنعشة.",
    origin: "موطنه الأصلي أوروبا وحوض البحر المتوسط، وينتشر الآن زراعيًا وبريًا في معظم أنحاء العالم.",
    plantingTime: "يُزرع في الربيع (مارس-أبريل)، وينمو جيدًا طوال فصلي الربيع والصيف.",
    care: [
      "ري منتظم؛ يحب الرطوبة ولا يتحمل الجفاف الشديد",
      "يفضّل الشمس الجزئية أو الظل الخفيف في المناطق الحارة",
      "تربة رطبة غنية بالمادة العضوية، ويُفضَّل زراعته في أصيص",
      "تسميد خفيف شهريًا بسماد متوازن خلال موسم النمو"
    ],
    wikiSlug: "نعناع"
  }
];

// ---------------------------------------------------------------------
// أدوات مساعدة
// ---------------------------------------------------------------------
function normalize(str = "") {
  return String(str)
    .trim()
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function findLocal(query) {
  const q = normalize(query);
  if (!q) return null;
  return (
    PLANTS_DB.find((plant) =>
      plant.names.some(
        (n) => normalize(n) === q || normalize(n).includes(q) || q.includes(normalize(n))
      )
    ) || null
  );
}

// ---------------------------------------------------------------------
// ذاكرة تخزين مؤقت بسيطة في الذاكرة (In-memory cache) — صالحة 24 ساعة
// لتقليل عدد الطلبات المرسلة إلى ويكيبيديا لنفس الاستعلام
// ---------------------------------------------------------------------
const cache = new Map();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}

function setCached(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

// ---------------------------------------------------------------------
// استخراج استدلالي بسيط للحقول الأربعة من نص مقالة ويكيبيديا، بلا اختراع:
// كل حقل إمّا جملة/جمل مستخرجة فعليًا من النص، أو null إن لم توجد
// ---------------------------------------------------------------------
function splitSentences(text) {
  return text
    .split(/(?<=[.؟!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractFields(fullText) {
  const sentences = splitSentences(fullText);

  const originKeywords = ["موطن", "موطنه", "موطنها", "ينمو في", "ينتشر في", "أصل النبات", "موطنها الأصلي"];
  const plantingKeywords = ["يُزرع", "تُزرع", "تزرع", "يزرع في", "موسم الزراعة", "غرس", "زراعته"];
  const careKeywords = ["الري", "سقي", "العناية", "يحتاج إلى", "تحتاج إلى", "التربة", "الإضاءة", "التسميد"];

  const pick = (keywords, max) => {
    const found = sentences.filter((s) => keywords.some((k) => s.includes(k)));
    return found.length ? found.slice(0, max) : null;
  };

  const originSentences = pick(originKeywords, 2);
  const plantingSentences = pick(plantingKeywords, 2);
  const careSentences = pick(careKeywords, 4);

  return {
    definition: sentences.length ? sentences.slice(0, 3).join(" ") : null,
    origin: originSentences ? originSentences.join(" ") : null,
    plantingTime: plantingSentences ? plantingSentences.join(" ") : null,
    care: careSentences // array أو null
  };
}

// ---------------------------------------------------------------------
// استخراج الحقول عبر نموذج Gemini (Google Generative Language API)
// يُعطى النموذج نص المقالة فقط، ويُطلب منه الالتزام الصارم بهذا النص
// وعدم اختراع أي معلومة غير مذكورة فيه؛ أي حقل غير موجود يُعاد كـ null.
// عند أي فشل (مفتاح غير صالح، حصة منتهية، مهلة، استجابة غير صالحة)
// نرمي استثناءً ليتولى المستدعي العودة للاستخراج الاستدلالي البديل.
// ---------------------------------------------------------------------
async function extractFieldsWithGemini(plantTitle, articleText) {
  if (!GEMINI_API_KEY) throw new Error("gemini-no-api-key");

  // تقليص النص لتفادي تكلفة/تأخير غير ضروريين مع مقالات طويلة جدًا
  const trimmedText = articleText.slice(0, 6000);

  const prompt =
    `فيما يلي نص مقالة ويكيبيديا العربية عن نبات اسمه "${plantTitle}".\n` +
    `اعتمد حصريًا على المعلومات المذكورة صراحة في هذا النص، ولا تستخدم أي معرفة ` +
    `عامة أو معلومات من خارج النص، ولا تخترع أي شيء غير مذكور فيه.\n\n` +
    `استخرج من النص أربعة حقول:\n` +
    `1) definition: تعريف مختصر وواضح للنبتة (جملتان إلى ثلاث جمل)\n` +
    `2) origin: الموطن الجغرافي الأصلي للنبتة\n` +
    `3) plantingTime: أفضل وقت/موسم لزراعتها إن ورد\n` +
    `4) care: قائمة نقاط عملية عن العناية بها (ري، إضاءة، تربة، تسميد) إن وردت\n\n` +
    `إن لم يذكر النص معلومة واضحة لأحد الحقول، أرجع قيمته null بالضبط — لا تخمّن ولا تعمّم.\n` +
    `أجب حصرًا بكائن JSON صالح بالشكل التالي ولا شيء غيره:\n` +
    `{"definition": string|null, "origin": string|null, "plantingTime": string|null, "care": string[]|null}\n\n` +
    `--- نص المقالة ---\n${trimmedText}`;

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent` +
    `?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json"
    }
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`gemini-http-${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("gemini-empty-response");

  // إزالة أي أسيجة Markdown محتملة (```json ... ```) قبل التحليل
  const cleaned = text.trim().replace(/^```json\s*|^```\s*|```$/g, "");

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (e) {
    throw new Error("gemini-invalid-json");
  }

  return {
    definition: parsed.definition || null,
    origin: parsed.origin || null,
    plantingTime: parsed.plantingTime || null,
    care: Array.isArray(parsed.care) && parsed.care.length ? parsed.care : null
  };
}

// ---------------------------------------------------------------------
// البحث الحي عبر MediaWiki API الخاص بويكيبيديا العربية
// الخطوة 1: action=query&list=search لإيجاد أقرب مقالة مطابقة
// الخطوة 2: action=query&prop=extracts لجلب نص المقالة كاملًا كنص صرف
// ---------------------------------------------------------------------
async function searchWikipedia(query) {
  const headers = { "User-Agent": "IarefNabatak/1.0 (plant-info educational app)" };

  const searchUrl =
    "https://ar.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=" +
    encodeURIComponent(query);
  const searchRes = await fetch(searchUrl, { headers });
  if (!searchRes.ok) throw new Error("wiki-search-http-" + searchRes.status);
  const searchData = await searchRes.json();
  const hit = searchData?.query?.search?.[0];
  if (!hit) return null; // لا توجد نتيجة مطابقة إطلاقًا

  const title = hit.title;
  const extractUrl =
    "https://ar.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&titles=" +
    encodeURIComponent(title);
  const extractRes = await fetch(extractUrl, { headers });
  if (!extractRes.ok) throw new Error("wiki-extract-http-" + extractRes.status);
  const extractData = await extractRes.json();
  const pages = extractData?.query?.pages || {};
  const page = Object.values(pages)[0];
  const extractText = page?.extract ? String(page.extract).trim() : "";
  if (!extractText) return null;

  const pageUrl = "https://ar.wikipedia.org/wiki/" + encodeURIComponent(title.replace(/ /g, "_"));
  return { title, extractText, pageUrl };
}

// ---------------------------------------------------------------------
// المسار الرئيسي
// ---------------------------------------------------------------------
app.get("/api/plant-search", async (req, res) => {
  const query = (req.query.q || "").toString().trim();
  if (!query) {
    return res.status(400).json({ error: "الرجاء إدخال اسم النبتة في المعامل q" });
  }

  // 1) تحقق من قاعدة البيانات المحلية أولًا (أسرع وأدق مصدر متاح)
  const local = findLocal(query);
  if (local) {
    return res.json({
      source: "محلي",
      query,
      displayName: local.displayName,
      scientific: local.scientific,
      definition: local.definition,
      origin: local.origin,
      plantingTime: local.plantingTime,
      care: local.care,
      wikiUrl: "https://ar.wikipedia.org/wiki/" + encodeURIComponent(local.wikiSlug || local.displayName),
      wikiVerified: true
    });
  }

  // 2) تحقق من الذاكرة المؤقتة لتفادي تكرار نفس طلب البحث الحي
  const cacheKey = normalize(query);
  const cached = getCached(cacheKey);
  if (cached) {
    return res.json({ ...cached, fromCache: true });
  }

  // 3) البحث الحي في ويكيبيديا العربية
  try {
    const wiki = await searchWikipedia(query);

    if (!wiki) {
      // لا توجد مقالة مطابقة — رابط بحث احتياطي آمن، بلا اختراع محتوى
      const fallback = {
        source: "غير موجود",
        query,
        displayName: query,
        scientific: null,
        definition: null,
        origin: null,
        plantingTime: null,
        care: null,
        wikiUrl: "https://ar.wikipedia.org/wiki/Special:Search?search=" + encodeURIComponent(query),
        wikiVerified: false
      };
      return res.json(fallback);
    }

    // نحاول أولًا تلخيص واستخراج الحقول عبر Gemini (أدق وأكثر طلاقة)،
    // وإن تعذّر ذلك لأي سبب (بلا مفتاح، فشل شبكة، حصة منتهية...) نعود
    // فورًا للاستخراج الاستدلالي بالكلمات المفتاحية كخطة بديلة مضمونة
    let fields;
    let extractionMethod;
    try {
      fields = await extractFieldsWithGemini(wiki.title, wiki.extractText);
      extractionMethod = "gemini";
    } catch (geminiErr) {
      console.warn("Gemini extraction failed, falling back to heuristic:", geminiErr.message);
      fields = extractFields(wiki.extractText);
      extractionMethod = "heuristic";
    }

    const result = {
      source: "ويب",
      query,
      displayName: wiki.title,
      scientific: null,
      definition: fields.definition,
      origin: fields.origin,
      plantingTime: fields.plantingTime,
      care: fields.care,
      wikiUrl: wiki.pageUrl,
      wikiVerified: true,
      extractionMethod // "gemini" أو "heuristic" — تستخدمها الواجهة لاختيار الشارة المناسبة
    };
    setCached(cacheKey, result);
    return res.json(result);
  } catch (err) {
    console.error("plant-search error:", err.message);
    // فشل الشبكة أو تعذّر الوصول إلى ويكيبيديا — لا نخترع بيانات
    return res.status(503).json({
      source: "خطأ",
      query,
      error: "تعذر الوصول إلى الإنترنت أو إلى ويكيبيديا العربية حاليًا",
      wikiUrl: "https://ar.wikipedia.org/wiki/Special:Search?search=" + encodeURIComponent(query),
      wikiVerified: false
    });
  }
});

app.listen(PORT, () => {
  console.log(`✅ خادم "اعرف نباتك" يعمل على http://localhost:${PORT}`);
});
