// ★ここを自分のSupabaseのURLとAnon Keyに書き換える！
const SUPABASE_URL = "https://cradkekjijhtgsexkgjt.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNyYWRrZWtqaWpodGdzZXhrZ2p0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyOTIzNjAsImV4cCI6MjExMjg2ODM2MH0.QwKnTXnxPdR6NJh7V-4B5ITFmvt6MVAy-zA8pc-BEEg";

const STORAGE_BUCKET = "character-images";
const LOCAL_CACHE_KEY = "sosaku_characters_supabase_cache_v1";
const WORLDS_CACHE_KEY = "sosaku_worlds_supabase_cache_v1";

const worldName = (w) => {
  if (!w) return "";
  if (typeof w === "string") return w;
  if (typeof w === "object") return w.name || "";
  return String(w);
};

const defaultWorlds = [
  { id: null, name: "世界観A", sortOrder: 1 },
  { id: null, name: "世界観B", sortOrder: 2 },
  { id: null, name: "世界観C", sortOrder: 3 }
];

function normalizeWorlds(list) {
  if (!Array.isArray(list)) return [...defaultWorlds];
  const seen = new Set();
  const out = [];
  list.forEach((item, idx) => {
    const name = worldName(item).trim();
    if (!name || seen.has(name)) return;
    seen.add(name);
    out.push({
      id: typeof item === "object" && item ? item.id ?? null : null,
      name,
      sortOrder: typeof item === "object" && item ? item.sortOrder ?? item.sort_order ?? idx + 1 : idx + 1
    });
  });
  return out.length > 0 ? out : [...defaultWorlds];
}

function saveWorldsCache(list) {
  try {
    localStorage.setItem(WORLDS_CACHE_KEY, JSON.stringify(normalizeWorlds(list)));
  } catch (e) {
    console.warn("世界観キャッシュ保存スキップ:", e);
  }
}

function loadWorldsCache() {
  try {
    const raw = localStorage.getItem(WORLDS_CACHE_KEY);
    if (raw) return normalizeWorlds(JSON.parse(raw));
  } catch (e) {
    console.warn("世界観キャッシュ読込失敗:", e);
  }
  return null;
}

let worlds = loadWorldsCache() || [...defaultWorlds];

// サンプルデータ（DBが空のときに初期投入するよ）
const defaultCharacters = [
  {
    name: "サンプルキャラ1",
    world: "世界観A",
    age: "(21)",
    birthday: "10月14日",
    height: "178cm",
    pronoun: "俺",
    role: "王立騎士団・副隊長",
    likes: "甘いもの、昼寝",
    dislikes: "早起き、書類仕事",
    icon: "images/icon1.png",
    mainImage: "images/chara1.png",
    description: "サンプルのキャラ設定だよ！\n左上の「編集する」からいつでも書き換えられるよ。",
    links: [
      {
        title: "Skeb納品イラスト",
        credit: "〇〇様",
        url: "https://skeb.jp/"
      }
    ],
    gallery: [
      "images/gal1_1.png",
      "images/gal1_2.png"
    ]
  }
];

const hasSupabaseConfig =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("あなたのプロジェクトID") &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_ANON_KEY.includes("あなたのanonキー");

const sb = hasSupabaseConfig
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

function saveLocalCache(list) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn("ローカルキャッシュ保存スキップ:", e);
  }
}

function loadLocalCache() {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn("ローカルキャッシュ読込失敗:", e);
  }
  return null;
}

function rowToCharacter(row) {
  return {
    id: row.id,
    sortOrder: row.sort_order ?? 0,
    name: row.name || "",
    world: worldName(row.world),
    age: row.age || "",
    birthday: row.birthday || "",
    height: row.height || "",
    pronoun: row.pronoun || "",
    role: row.role || "",
    likes: row.likes || "",
    dislikes: row.dislikes || "",
    icon: row.icon || "",
    mainImage: row.main_image || "",
    description: row.description || "",
    links: Array.isArray(row.links) ? row.links : [],
    gallery: Array.isArray(row.gallery) ? row.gallery : []
  };
}

function characterToRow(chara, sortOrder = 0) {
  const payload = {
    sort_order: sortOrder,
    name: chara.name,
    world: worldName(chara.world),
    age: chara.age || "",
    birthday: chara.birthday || "",
    height: chara.height || "",
    pronoun: chara.pronoun || "",
    role: chara.role || "",
    likes: chara.likes || "",
    dislikes: chara.dislikes || "",
    icon: chara.icon || "",
    main_image: chara.
