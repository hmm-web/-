// ★ここを自分のSupabaseのURLとAnon Keyに書き換える！
const SUPABASE_URL = "https://cradkekjijhtgsexkgjt.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNyYWRrZWtqaWpodGdzZXhrZ2p0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyOTIzNjAsImV4cCI6MjExMjg2ODM2MH0.QwKnTXnxPdR6NJh7V-4B5ITFmvt6MVAy-zA8pc-BEEg";

const STORAGE_BUCKET = "character-images";
const LOCAL_CACHE_KEY = "sosaku_characters_supabase_cache_v1";

// ★ここに自分の世界観（タブ名）を好きなだけ書く！
const WORLDS_CACHE_KEY = "sosaku_worlds_supabase_cache_v1";
const defaultWorlds = [
  { id: null, name: "世界観A", sortOrder: 1 },
  { id: null, name: "世界観B", sortOrder: 2 },
  { id: null, name: "世界観C", sortOrder: 3 }
];

function saveWorldsCache(list) {
  try {
    localStorage.setItem(WORLDS_CACHE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn("世界観キャッシュ保存スキップ:", e);
  }
}

function loadWorldsCache() {
  try {
    const raw = localStorage.getItem(WORLDS_CACHE_KEY);
    if (raw) return JSON.parse(raw);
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

// DBの行 <-> アプリ内で使うキャラオブジェクト変換
function rowToCharacter(row) {
  return {
    id: row.id,
    sortOrder: row.sort_order ?? 0,
    name: row.name || "",
    world: row.world || "",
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
    world: chara.world || "",
    age: chara.age || "",
    birthday: chara.birthday || "",
    height: chara.height || "",
    pronoun: chara.pronoun || "",
    role: chara.role || "",
    likes: chara.likes || "",
    dislikes: chara.dislikes || "",
    icon: chara.icon || "",
    main_image: chara.mainImage || "",
    description: chara.description || "",
    links: chara.links || [],
    gallery: chara.gallery || []
  };
  if (chara.id) payload.id = chara.id;
  return payload;
}

let characters = loadLocalCache() || [...defaultCharacters];
let currentWorld = "ALL";
let editingIndex = null;
let activeModalIndex = null;
let isSyncing = false;

const grid = document.getElementById("chara-grid");
const tabsContainer = document.getElementById("world-tabs");
const worldSelect = document.getElementById("input-world");

const modal = document.getElementById("modal");
const overlay = document.getElementById("modal-overlay");
const closeBtn = document.getElementById("modal-close");
const modalEditBtn = document.getElementById("modal-edit-btn");
const modalDeleteBtn = document.getElementById("modal-delete-btn");

const addSection = document.getElementById("add-chara-section");
const formTitle = document.getElementById("form-title");
const closeFormBtn = document.getElementById("close-form-btn");
const saveCharaBtn = document.getElementById("save-chara-btn");
const resetStorageBtn = document.getElementById("reset-storage-btn");

const linkInputsList = document.getElementById("link-inputs-list");
const addLinkRowBtn = document.getElementById("add-link-row-btn");

// --- Supabase 読み込み・同期・Storageアップロード ---
async function fetchCharactersFromSupabase() {
  if (!sb) {
    renderGrid();
    return;
  }

  const { data, error } = await sb
    .from("characters")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Supabase読み込みエラー:", error);
    renderGrid();
    return;
  }

  if (!data || data.length === 0) {
    const seedRows = defaultCharacters.map((c, idx) => characterToRow(c, idx));
    const { data: inserted, error: seedError } = await sb
      .from("characters")
      .insert(seedRows)
      .select();

    if (!seedError && inserted) {
      characters = inserted.map(rowToCharacter);
    } else {
      characters = [...defaultCharacters];
    }
  } else {
    characters = data.map(rowToCharacter);
  }

  saveLocalCache(characters);
  renderGrid();
}

async function upsertCharacterToSupabase(chara, sortOrder) {
  if (!sb) return chara;

  const rowPayload = characterToRow(chara, sortOrder);
  if (chara.id) {
    const { data, error } = await sb
      .from("characters")
      .update(rowPayload)
      .eq("id", chara.id)
      .select()
      .single();
    if (error) throw error;
    return rowToCharacter(data);
  } else {
    const { data, error } = await sb
      .from("characters")
      .insert(rowPayload)
      .select()
      .single();
    if (error) throw error;
    return rowToCharacter(data);
  }
}

async function deleteCharacterFromSupabase(chara) {
  if (!sb || !chara?.id) return;
  const { error } = await sb
    .from("characters")
    .delete()
    .eq("id", chara.id);
  if (error) throw error;
}

// DataURLをSupabase Storageにアップして公開URLを返す
async function uploadDataUrlToStorage(dataUrl, folder = "misc") {
  if (!sb) return dataUrl;
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;

  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const ext = blob.type === "image/png" ? "png" : "jpg";
  const filePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await sb.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, blob, {
      contentType: blob.type || "image/jpeg",
      upsert: false
    });

  if (error) throw error;

  const { data } = sb.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

// --- ギャラリー拡大表示（左右矢印送り＆スワイプ対応） ---
const lightbox = document.getElementById("lightbox");
const lightboxOverlay = document.getElementById("lightbox-overlay");
const lightboxClose = document.getElementById("lightbox-close");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxPrev = document.getElementById("lightbox-prev");
const lightboxNext = document.getElementById("lightbox-next");
const lightboxCounter = document.getElementById("lightbox-counter");

let lightboxState = {
  images: [],
  currentIndex: 0,
  touchStartX: 0
};

function updateLightboxView() {
  const total = lightboxState.images.length;
  if (total === 0) return;

  lightboxImg.src = lightboxState.images[lightboxState.currentIndex];
  lightboxCounter.textContent = `${lightboxState.currentIndex + 1} / ${total}`;

  if (total <= 1) {
    lightboxPrev.classList.add("hidden");
    lightboxNext.classList.add("hidden");
  } else {
    lightboxPrev.classList.remove("hidden");
    lightboxNext.classList.remove("hidden");
  }
}

function openLightbox(images, startIndex = 0) {
  if (!images || images.length === 0) return;
  lightboxState.images = images;
  lightboxState.currentIndex = startIndex;
  updateLightboxView();
  lightbox.classList.remove("hidden");
}

function closeLightbox() {
  lightbox.classList.add("hidden");
  lightboxImg.src = "";
}

function showPrevImage() {
  const total = lightboxState.images.length;
  if (total <= 1) return;
  lightboxState.currentIndex = (lightboxState.currentIndex - 1 + total) % total;
  updateLightboxView();
}

function showNextImage() {
  const total = lightboxState.images.length;
  if (total <= 1) return;
  lightboxState.currentIndex = (lightboxState.currentIndex + 1) % total;
  updateLightboxView();
}

lightboxPrev.addEventListener("click", (e) => {
  e.stopPropagation();
  showPrevImage();
});

lightboxNext.addEventListener("click", (e) => {
  e.stopPropagation();
  showNextImage();
});

lightboxClose.addEventListener("click", closeLightbox);
lightboxOverlay.addEventListener("click", closeLightbox);

lightboxImg.addEventListener("touchstart", (e) => {
  lightboxState.touchStartX = e.changedTouches[0].screenX;
}, { passive: true });

lightboxImg.addEventListener("touchend", (e) => {
  const diff = e.changedTouches[0].screenX - lightboxState.touchStartX;
  if (Math.abs(diff) > 40) {
    if (diff > 0) showPrevImage();
    else showNextImage();
  }
}, { passive: true });

document.addEventListener("keydown", (e) => {
  if (lightbox.classList.contains("hidden")) return;
  if (e.key === "Escape") closeLightbox();
  else if (e.key === "ArrowLeft") showPrevImage();
  else if (e.key === "ArrowRight") showNextImage();
});

// --- リンク入力欄 ---
function addLinkInputRow(data = { title: "", credit: "", url: "" }) {
  const row = document.createElement("div");
  row.className = "link-input-card";
  row.innerHTML = `
    <div class="link-input-top">
      <input type="text" class="link-title" placeholder="タイトル（例：Skeb納品 / 誕生日イラスト）" value="${data.title || ""}">
      <button type="button" class="remove-link-btn">削除</button>
    </div>
    <input type="text" class="link-credit" placeholder="作者・メモ（例：〇〇様 / Skeb）" value="${data.credit || ""}">
    <input type="url" class="link-url" placeholder="URL（例：https://skeb.jp/...）" value="${data.url || ""}">
  `;
  row.querySelector(".remove-link-btn").addEventListener("click", () => {
    row.remove();
  });
  linkInputsList.appendChild(row);
}

addLinkRowBtn.addEventListener("click", () => addLinkInputRow());

function collectLinksFromForm() {
  const rows = Array.from(linkInputsList.querySelectorAll(".link-input-card"));
  return rows
    .map((row) => ({
      title: row.querySelector(".link-title").value.trim(),
      credit: row.querySelector(".link-credit").value.trim(),
      url: row.querySelector(".link-url").value.trim()
    }))
    .filter((item) => item.url !== "" || item.title !== "");
}

// --- 正方形アイコンのトリミング ---
const iconInput = document.getElementById("input-icon");
const cropperArea = document.getElementById("cropper-area");
const cropBox = document.getElementById("crop-box");
const cropPreviewImg = document.getElementById("crop-preview-img");
const cropZoom = document.getElementById("crop-zoom");

let cropState = {
  loaded: false,
  img: null,
  baseScale: 1,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  dragging: false,
  startX: 0,
  startY: 0
};

function resetCropper() {
  cropState.loaded = false;
  cropState.img = null;
  cropperArea.style.display = "none";
  cropPreviewImg.src = "";
}

function updateCropPreview() {
  if (!cropState.loaded || !cropState.img) return;
  const boxSize = 180;
  const scale = cropState.baseScale * cropState.zoom;
  const dispW = cropState.img.width * scale;
  const dispH = cropState.img.height * scale;

  const minX = boxSize - dispW;
  const minY = boxSize - dispH;
  cropState.offsetX = Math.min(0, Math.max(minX, cropState.offsetX));
  cropState.offsetY = Math.min(0, Math.max(minY, cropState.offsetY));

  cropPreviewImg.style.width = `${dispW}px`;
  cropPreviewImg.style.height = `${dispH}px`;
  cropPreviewImg.style.transform = `translate(${cropState.offsetX}px, ${cropState.offsetY}px)`;
}

iconInput.addEventListener("change", () => {
  const file = iconInput.files[0];
  document.getElementById("name-icon").textContent = file ? file.name : "選択されていません";
  if (!file) {
    resetCropper();
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const boxSize = 180;
      const baseScale = Math.max(boxSize / img.width, boxSize / img.height);
      cropState.loaded = true;
      cropState.img = img;
      cropState.baseScale = baseScale;
      cropState.zoom = 1;
      cropZoom.value = "1";
      cropState.offsetX = (boxSize - img.width * baseScale) / 2;
      cropState.offsetY = (boxSize - img.height * baseScale) / 2;

      cropPreviewImg.src = reader.result;
      cropperArea.style.display = "block";
      updateCropPreview();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

cropZoom.addEventListener("input", () => {
  if (!cropState.loaded) return;
  const boxSize = 180;
  const oldScale = cropState.baseScale * cropState.zoom;
  const centerX = (boxSize / 2 - cropState.offsetX) / oldScale;
  const centerY = (boxSize / 2 - cropState.offsetY) / oldScale;

  cropState.zoom = parseFloat(cropZoom.value);
  const newScale = cropState.baseScale * cropState.zoom;
  cropState.offsetX = boxSize / 2 - centerX * newScale;
  cropState.offsetY = boxSize / 2 - centerY * newScale;
  updateCropPreview();
});

cropBox.addEventListener("pointerdown", (e) => {
  if (!cropState.loaded) return;
  cropState.dragging = true;
  cropState.startX = e.clientX - cropState.offsetX;
  cropState.startY = e.clientY - cropState.offsetY;
  cropBox.setPointerCapture(e.pointerId);
});

cropBox.addEventListener("pointermove", (e) => {
  if (!cropState.dragging) return;
  cropState.offsetX = e.clientX - cropState.startX;
  cropState.offsetY = e.clientY - cropState.startY;
  updateCropPreview();
});

cropBox.addEventListener("pointerup", () => {
  cropState.dragging = false;
});

function getCroppedIconDataUrl(outputSize = 500, quality = 0.86) {
  const boxSize = 180;
  const scale = cropState.baseScale * cropState.zoom;
  const sx = -cropState.offsetX / scale;
  const sy = -cropState.offsetY / scale;
  const sSize = boxSize / scale;

  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(cropState.img, sx, sy, sSize, sSize, 0, 0, outputSize, outputSize);
  return canvas.toDataURL("image/jpeg", quality);
}

document.getElementById("input-main").addEventListener("change", (e) => {
  const f = e.target.files[0];
  document.getElementById("name-main").textContent = f ? f.name : "選択されていません";
});

document.getElementById("input-gallery").addEventListener("change", (e) => {
  const files = Array.from(e.target.files || []);
  const label = document.getElementById("name-gallery");
  if (files.length === 0) label.textContent = "選択されていません";
  else if (files.length === 1) label.textContent = files[0].name;
  else label.textContent = `${files.length}枚選択中`;
});

// --- 世界観タブ ---
function initWorlds() {
  tabsContainer.innerHTML = "";
  worldSelect.innerHTML = "";

  const allTab = document.createElement("button");
  allTab.type = "button";
  allTab.className = "world-tab" + (currentWorld === "ALL" ? " active" : "");
  allTab.textContent = "ALL";
  allTab.addEventListener("click", () => {
    currentWorld = "ALL";
    initWorlds();
    renderGrid();
  });
  tabsContainer.appendChild(allTab);

  worlds.forEach((w) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "world-tab" + (currentWorld === w ? " active" : "");
    btn.textContent = w;
    btn.addEventListener("click", () => {
      currentWorld = w;
      initWorlds();
      renderGrid();
    });
    tabsContainer.appendChild(btn);

    const opt = document.createElement("option");
    opt.value = w;
    opt.textContent = w;
    worldSelect.appendChild(opt);
  });
}

// --- 一覧描画 ---
function renderGrid() {
  grid.innerHTML = "";
  characters.forEach((chara, index) => {
    if (currentWorld !== "ALL" && chara.world !== currentWorld) return;

    const card = document.createElement("div");
    card.className = "chara-card";
    card.innerHTML = `
      <img src="${chara.icon}" alt="${chara.name}">
      <div class="name">${chara.name}</div>
    `;
    card.addEventListener("click", () => openModal(index));
    grid.appendChild(card);
  });

  const addCard = document.createElement("div");
  addCard.className = "chara-card";
  addCard.innerHTML = `
    <div class="add-card-box">＋</div>
    <div class="name" style="color: #88889a;">追加</div>
  `;
  addCard.addEventListener("click", () => openAddForm());
  grid.appendChild(addCard);
}

// --- フォーム開閉 ---
function clearFormInputs() {
  [
    "input-name", "input-age", "input-birthday", "input-height",
    "input-pronoun", "input-role", "input-likes", "input-dislikes",
    "input-desc", "input-icon", "input-main", "input-gallery"
  ].forEach((id) => {
    document.getElementById(id).value = "";
  });
  document.getElementById("name-icon").textContent = "選択されていません";
  document.getElementById("name-main").textContent = "選択されていません";
  document.getElementById("name-gallery").textContent = "選択されていません";
  linkInputsList.innerHTML = "";
  resetCropper();
}

function openAddForm() {
  editingIndex = null;
  clearFormInputs();
  formTitle.textContent = "キャラ追加";
  saveCharaBtn.textContent = "一覧に追加する";
  if (currentWorld !== "ALL") {
    worldSelect.value = currentWorld;
  }
  addSection.style.display = "block";
  addSection.scrollIntoView({ behavior: "smooth" });
}

function openEditForm(index) {
  const chara = characters[index];
  if (!chara) return;

  editingIndex = index;
  clearFormInputs();

  formTitle.textContent = `「${chara.name}」を編集`;
  saveCharaBtn.textContent = "変更を保存する";

  document.getElementById("input-name").value = chara.name || "";
  if (chara.world && worlds.includes(chara.world)) {
    worldSelect.value = chara.world;
  }
  document.getElementById("input-age").value = chara.age || "";
  document.getElementById("input-birthday").value = chara.birthday || "";
  document.getElementById("input-height").value = chara.height || "";
  document.getElementById("input-pronoun").value = chara.pronoun || "";
  document.getElementById("input-role").value = chara.role || "";
  document.getElementById("input-likes").value = chara.likes || "";
  document.getElementById("input-dislikes").value = chara.dislikes || "";
  document.getElementById("input-desc").value = chara.description || "";

  (chara.links || []).forEach((link) => addLinkInputRow(link));

  document.getElementById("name-icon").textContent = "現在の画像を維持（変更する場合は選択）";
  document.getElementById("name-main").textContent = "現在の画像を維持（変更する場合は選択）";
  document.getElementById("name-gallery").textContent = `現在 ${(chara.gallery || []).length}枚（追加する場合は選択）`;

  closeModal();
  addSection.style.display = "block";
  addSection.scrollIntoView({ behavior: "smooth" });
}

// --- 詳細モーダル ---
function openModal(index) {
  const chara = characters[index];
  if (!chara) return;
  activeModalIndex = index;

  document.getElementById("detail-img").src = chara.mainImage || chara.icon || "";
  document.getElementById("detail-name").textContent = chara.name || "";
  document.getElementById("detail-age").textContent = chara.age || "";
  document.getElementById("detail-desc").textContent = chara.description || "";

  const badge = document.getElementById("detail-world-badge");
  if (chara.world) {
    badge.textContent = chara.world;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }

  const profileItems = [
    { label: "誕生日", value: chara.birthday },
    { label: "身長", value: chara.height },
    { label: "一人称", value: chara.pronoun },
    { label: "所属・職業", value: chara.role },
    { label: "好きなもの", value: chara.likes },
    { label: "苦手なもの", value: chara.dislikes }
  ];

  const tbody = document.getElementById("profile-tbody");
  tbody.innerHTML = "";
  profileItems.forEach((item) => {
    if (item.value && item.value.trim() !== "") {
      const tr = document.createElement("tr");
      tr.innerHTML = `<th>${item.label}</th><td>${item.value}</td>`;
      tbody.appendChild(tr);
    }
  });

  const linksSection = document.getElementById("detail-links-section");
  const linksList = document.getElementById("links-list");
  linksList.innerHTML = "";
  const validLinks = (chara.links || []).filter((l) => l.url || l.title);

  if (validLinks.length > 0) {
    linksSection.style.display = "block";
    validLinks.forEach((link) => {
      const a = document.createElement("a");
      a.className = "artwork-link-card";
      a.href = link.url || "#";
      if (link.url) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      a.innerHTML = `
        <div class="artwork-link-info">
          <span class="artwork-link-title">${link.title || link.url}</span>
          ${link.credit ? `<span class="artwork-link-credit">${link.credit}</span>` : ""}
        </div>
        <span class="artwork-link-arrow">↗</span>
      `;
      linksList.appendChild(a);
    });
  } else {
    linksSection.style.display = "none";
  }

  const gallerySection = document.getElementById("detail-gallery-section");
  const galleryGrid = document.getElementById("gallery-grid");
  galleryGrid.innerHTML = "";
  const galleryImages = chara.gallery || [];

  if (galleryImages.length > 0) {
    gallerySection.style.display = "block";
    galleryImages.forEach((imgSrc, imgIndex) => {
      const img = document.createElement("img");
      img.src = imgSrc;
      img.addEventListener("click", () => openLightbox(galleryImages, imgIndex));
      galleryGrid.appendChild(img);
    });
  } else {
    gallerySection.style.display = "none";
  }

  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  activeModalIndex = null;
}

closeBtn.addEventListener("click", closeModal);
overlay.addEventListener("click", closeModal);

modalEditBtn.addEventListener("click", () => {
  if (activeModalIndex !== null) {
    openEditForm(activeModalIndex);
  }
});

modalDeleteBtn.addEventListener("click", async () => {
  if (activeModalIndex === null || isSyncing) return;
  const target = characters[activeModalIndex];
  if (!confirm(`「${target.name}」を削除してもいい？`)) return;

  isSyncing = true;
  try {
    await deleteCharacterFromSupabase(target);
    characters.splice(activeModalIndex, 1);
    saveLocalCache(characters);
    closeModal();
    renderGrid();
  } catch (e) {
    console.error("削除エラー:", e);
    alert("Supabaseからの削除に失敗しちゃった…通信やポリシーを確認してみてね！");
  } finally {
    isSyncing = false;
  }
});

if (closeFormBtn) {
  closeFormBtn.addEventListener("click", () => {
    editingIndex = null;
    addSection.style.display = "none";
  });
}

function fileToResizedDataUrl(file, maxSize = 800, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// --- 保存ボタン（Supabase Storageに画像をアップしてDBへ保存） ---
saveCharaBtn.addEventListener("click", async () => {
  if (isSyncing) return;

  const name = document.getElementById("input-name").value.trim();
  const world = document.getElementById("input-world").value;
  const age = document.getElementById("input-age").value.trim();
  const birthday = document.getElementById("input-birthday").value.trim();
  const height = document.getElementById("input-height").value.trim();
  const pronoun = document.getElementById("input-pronoun").value.trim();
  const role = document.getElementById("input-role").value.trim();
  const likes = document.getElementById("input-likes").value.trim();
  const dislikes = document.getElementById("input-dislikes").value.trim();
  const desc = document.getElementById("input-desc").value;
  const links = collectLinksFromForm();

  const mainFile = document.getElementById("input-main").files[0];
  const galleryFiles = Array.from(document.getElementById("input-gallery").files || []);

  if (!name) {
    alert("なまえを入れてね！");
    return;
  }

  isSyncing = true;
  const originalBtnText = saveCharaBtn.textContent;
  saveCharaBtn.textContent = "同期中...";
  saveCharaBtn.disabled = true;

  try {
    const prev = editingIndex !== null ? characters[editingIndex] : null;

    let iconUrl = prev ? prev.icon : "images/icon1.png";
    if (cropState.loaded && cropState.img) {
      const croppedDataUrl = getCroppedIconDataUrl(500, 0.86);
      iconUrl = await uploadDataUrlToStorage(croppedDataUrl, "icons");
    }

    let mainUrl = prev ? prev.mainImage : iconUrl;
    if (mainFile) {
      const resizedMain = await fileToResizedDataUrl(mainFile, 900, 0.85);
      mainUrl = await uploadDataUrlToStorage(resizedMain, "main");
    } else if (!prev && cropState.loaded && iconInput.files[0]) {
      const rawMain = await fileToResizedDataUrl(iconInput.files[0], 900, 0.85);
      mainUrl = await uploadDataUrlToStorage(rawMain, "main");
    }

    const uploadedGalleryUrls = await Promise.all(
      galleryFiles.map(async (f) => {
        const resized = await fileToResizedDataUrl(f, 800, 0.8);
        return uploadDataUrlToStorage(resized, "gallery");
      })
    );
    const galleryUrls = prev
      ? [...(prev.gallery || []), ...uploadedGalleryUrls]
      : uploadedGalleryUrls;

    const targetIndex = editingIndex !== null ? editingIndex : characters.length;
    const draftCharacter = {
      id: prev?.id,
      name,
      world,
      age,
      birthday,
      height,
      pronoun,
      role,
      likes,
      dislikes,
      icon: iconUrl,
      mainImage: mainUrl,
      description: desc,
      links,
      gallery: galleryUrls
    };

    const savedCharacter = await upsertCharacterToSupabase(draftCharacter, targetIndex);

    if (editingIndex !== null) {
      characters[editingIndex] = savedCharacter;
    } else {
      characters.push(savedCharacter);
    }

    saveLocalCache(characters);
    renderGrid();
    clearFormInputs();
    editingIndex = null;
    addSection.style.display = "none";
  } catch (e) {
    console.error("Supabase保存エラー:", e);
    alert("Supabaseへの保存に失敗しちゃった…URL・APIキー・SQLポリシーを確認してみてね！");
  } finally {
    isSyncing = false;
    saveCharaBtn.textContent = originalBtnText;
    saveCharaBtn.disabled = false;
  }
});

// 初期データに戻す
resetStorageBtn.addEventListener("click", async () => {
  if (isSyncing) return;
  if (!confirm("Supabaseに保存されているキャラデータをリセットして初期サンプルに戻す？")) return;

  isSyncing = true;
  try {
    if (sb) {
      const { error: delError } = await sb
        .from("characters")
        .delete()
        .not("id", "is", null);
      if (delError) throw delError;

      const seedRows = defaultCharacters.map((c, idx) => characterToRow(c, idx));
      const { data: inserted, error: insError } = await sb
        .from("characters")
        .insert(seedRows)
        .select();
      if (insError) throw insError;

      characters = (inserted || []).map(rowToCharacter);
    } else {
      characters = [...defaultCharacters];
    }

    saveLocalCache(characters);
    renderGrid();
  } catch (e) {
    console.error("リセットエラー:", e);
    alert("リセットに失敗しちゃった…！");
  } finally {
    isSyncing = false;
  }
});

// --- 強制リセット＆確実に動く三本線メニュー ---
(() => {
  const WORLD_KEY = "sosaku_custom_worlds_v1";

  // もし英語の残骸が入ってたら日本語に戻す（初回だけ）
  try {
    const raw = JSON.parse(localStorage.getItem(WORLD_KEY) || "null");
    if (!Array.isArray(raw) || raw.length === 0) {
      worlds.splice(0, worlds.length, "世界観A", "世界観B", "世界観C");
      localStorage.setItem(WORLD_KEY, JSON.stringify(worlds));
    }
  } catch (_) {}

  function saveWorlds() {
    try {
      localStorage.setItem(WORLD_KEY, JSON.stringify(worlds));
    } catch (_) {}
  }

  // 既存の三本線wrapがあれば作り直す
  document.getElementById("world-hamburger-wrap")?.remove();

  if (!tabsContainer) return;
  const parent = tabsContainer.parentElement;
  if (!parent) return;

  parent.style.display = "flex";
  parent.style.alignItems = "center";
  parent.style.gap = "8px";
  parent.style.position = "relative";
  tabsContainer.style.flex = "1";
  tabsContainer.style.minWidth = "0";

  const wrap = document.createElement("div");
  wrap.id = "world-hamburger-wrap";
  wrap.style.cssText = "position:relative;flex:0 0 auto;z-index:60;";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "☰";
  btn.style.cssText =
    "width:36px;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,0.25);background:#22252e;color:#fff;cursor:pointer;";

  const menu = document.createElement("div");
  menu.style.cssText =
    "display:none;position:fixed;top:auto;right:16px;z-index:9999;min-width:170px;padding:6px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);background:#181a20;box-shadow:0 12px 28px rgba(0,0,0,0.5);flex-direction:column;gap:2px;";

  const positionMenu = () => {
    const r = btn.getBoundingClientRect();
    menu.style.top = `${Math.round(r.bottom + 6)}px`;
    menu.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
  };

  const addItem = (label, danger, fn) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = `padding:10px 12px;border:0;border-radius:8px;background:transparent;color:${danger ? "#ff7b7b" : "#fff"};text-align:left;cursor:pointer;`;
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      menu.style.display = "none";
      await fn();
    });
    menu.appendChild(b);
  };

  addItem("＋ 世界観を追加", false, async () => {
    const name = prompt("新しい世界観の名前")?.trim();
    if (!name || worlds.includes(name)) return;
    worlds.push(name);
    saveWorlds();
    if (sb) {
      await sb.from("worlds").upsert({ name, sort_order: worlds.length }, { onConflict: "name" });
    }
    currentWorld = name;
    initWorlds();
    renderGrid();
  });

  addItem("名前を変更", false, async () => {
    if (currentWorld === "ALL") return alert("変更したい世界観タブを選んでね！");
    const nextName = prompt(`「${currentWorld}」の新しい名前`, currentWorld)?.trim();
    if (!nextName || nextName === currentWorld) return;
    const oldName = currentWorld;
    const i = worlds.indexOf(oldName);
    if (i !== -1) worlds[i] = nextName;
    characters.forEach((c) => {
      if (c.world === oldName) c.world = nextName;
    });
    saveWorlds();
    saveLocalCache(characters);
    if (sb) {
      await sb.from("worlds").update({ name: nextName }).eq("name", oldName);
      await sb.from("characters").update({ world: nextName }).eq("world", oldName);
    }
    currentWorld = nextName;
    initWorlds();
    renderGrid();
  });

  addItem("削除", true, async () => {
    if (currentWorld === "ALL") return alert("削除したい世界観タブを選んでね！");
    const target = currentWorld;
    if (!confirm(`「${target}」を削除する？（キャラは消えないよ）`)) return;
    const i = worlds.indexOf(target);
    if (i !== -1) worlds.splice(i, 1);
    saveWorlds();
    if (sb) {
      await sb.from("worlds").delete().eq("name", target);
    }
    currentWorld = "ALL";
    initWorlds();
    renderGrid();
  });

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = menu.style.display === "flex";
    if (open) {
      menu.style.display = "none";
    } else {
      positionMenu();
      menu.style.display = "flex";
    }
  });

document.querySelectorAll("#world-menu-btn, .world-menu-btn").forEach((el) => el.remove());

  document.addEventListener("click", () => {
    menu.style.display = "none";
  });

  wrap.appendChild(btn);
  document.body.appendChild(menu);
  parent.appendChild(wrap);

  initWorlds();
  renderGrid();
})();
