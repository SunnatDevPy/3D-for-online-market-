# OKA GO'SHT 3D do'kon: katta reja

Sana: 2026-12-15. Holat: 0- va 1-bosqich tayyor, 2-, 3- va 6-bosqichning katta qismi tayyor.

| Qism | Holat |
|---|---|
| Poydevor, testlar | Tayyor |
| Kolbasa vitrinasi | Tayyor |
| Sut mahsulotlari vitrinasi (34 xil) | Tayyor |
| Sirlar: oldida yotiq vitrina, orqasida polkali vitrina (27 xil model) | Tayyor |
| Xom go'sht: yotiq vitrina, orqasida osma qo'y va mol go'shti | Tayyor |
| 2 ta morozilnik: marinadlar, yarim tayyor | Tayyor |
| Ko'cha, zina, "OKA GO'SHT" peshlavhasi, o'zi ochiladigan eshik | Tayyor |
| Kassa va quruq polka | Eski ko'rinishda, yangilanadi |
| Non javoni, mayda jihozlar, savatlar | Qilinmagan |
| Og'irlik tanlash, qidiruv, saqlanadigan savat | Qilinmagan |
| Haqiqiy buyurtma (Aynex POS, to'lov) | Qilinmagan, sizdan ma'lumot kerak |

**Maqsad:** haqiqiy OKA do'koniga kirgandek his beradigan, jimirlamaydigan, xatosiz ishlaydigan va haqiqiy buyurtma qabul qiladigan 3D onlayn do'kon. Brauzerda, kompyuterda ham, telefonda ham.

**Asosiy qarorlar:**

1. Loyihani noldan yozmaymiz. Yurish, savat, kassa va POS shartnomasi ishlaydi, ularni saqlaymiz. Ko'rinish (zal, vitrina, mahsulot, yorug'lik) to'liq almashadi.
2. Realistik ko'rinish Blender'da tayyorlanadi: modellar va **oldindan hisoblangan yorug'lik** (baked lightmap). Jimirlashning asosiy davosi ham shu.
3. Avval **bitta kolbasa vitrinasi** 100% realistik qilinadi (1-namuna rasm). Sizga yoqsa, qolgan do'kon shu sifatda quriladi.

---

## 1. Namuna rasmlar

Hammasi [docs/namuna](docs/namuna) papkasida. Ular `public/` ichida emas, ya'ni saytga chiqmaydi: rasmlarda haqiqiy odamlar bor.

| Fayl | Nima ko'rsatadi | Nimani olamiz |
|---|---|---|
| [01-kolbasa-vitrina.webp](docs/namuna/01-kolbasa-vitrina.webp) | Kolbasa vitrinasi, to'g'ridan | 5 qavat, **surma** oyna eshiklar, qora ramka, tepa va pastda eman panel, oq narx yorliqlari, mahsulot terilishi |
| [02-kassa-va-kirish.webp](docs/namuna/02-kassa-va-kirish.webp) | Ichkaridan kirishga qarash | Kassa, tuxum taxlamlari, quruq polka, qizil soat, avtomat eshik, devor bo'ylab suv qadoqlari |
| [03-umumiy-zal.webp](docs/namuna/03-umumiy-zal.webp) | Kirishdan ichkariga qarash | Umumiy joylashuv, deli vitrina, osma lampalar, orqa ko'k devor, marmarsimon pol |
| [04-fasad-qish.jpg](docs/namuna/04-fasad-qish.jpg) | Tashqi ko'rinish | Qizil "GO'SHT MAHSULOTLARI" peshlavhasi, ko'k OKA tasmasi, qora zinapoya, panjara, qor |
| [00-hozirgi-holat.jpg](docs/namuna/00-hozirgi-holat.jpg) | O'yinning bugungi ko'rinishi | "Oldin va keyin" solishtirish uchun |

4-rasmdagi boladan faqat kayfiyat (qish, qor) olinadi. Haqiqiy odam yuzi o'yinga qo'shilmaydi.

### Hozirgi o'yin va haqiqiy do'kon farqi

| Joy | Hozir o'yinda | Haqiqiy do'konda | Ish |
|---|---|---|---|
| Shift | Oq panel, yog'och to'sinlar | **Qora katakli panjara (grilyato)**, usti qorong'i | Almashtirish |
| Yorug'lik | Kvadrat LED panellar | Qora trekda chiziqli LED va spot, oq osma lampalar | Almashtirish |
| Pol | Bej kafel | Kulrang, ko'kish, jigarrang marmarsimon yirik plita, **yaltiroq** | Almashtirish |
| Muzlatkich eshigi | Ochiladigan (swing) | **Surma (sliding)** | Modeli va animatsiyasi almashadi |
| Muzlatkich | Devor oldida turgan quti | **Eman devor ichiga o'rnatilgan**, 5 qavat | Qayta qurish |
| Deli vitrina | Bitta past stol | Qora oynali vitrina va uzun egri oynali sovutkichlar qatori | Qayta qurish |
| Orqa devor | Krem, qizil belgi | Ko'k devor, naqshli kafel, non javoni | Qayta qurish |
| Mahsulot | 24–1692 uchburchak, **teksturasiz** | Haqiqiy yorliq, plyonka yaltirashi, notekis terilish | Qayta qurish |
| Mayda narsalar | Deyarli yo'q | Tuxum, suv qadoqlari, qizil savatlar, kamera, konditsioner, soat | Qo'shish |

---

## 2. Hozirgi holat (o'lchangan va tekshirilgan)

| Ko'rsatkich | Natija |
|---|---|
| Texnologiya | React 18.3, three 0.170, R3F 8.18, drei 9.122, Vite 6.4, TypeScript 5.9 |
| `tsc --noEmit` | Xatosiz |
| Boshlang'ich kadr (1280×720, "Yuqori") | ~490 draw call, ~515 000 uchburchak |
| FPS | **O'lchanmadi**: brauzer oynasi fonda edi. 0-bosqichda o'lchanadi |
| 3D dagi mahsulot | 39 ta |
| Excel'dagi mahsulot | 1964 ta: 913 tasi qoldiqda bor, 183 tasida qoldiq manfiy, 10 tasi narxsiz |
| Kompyuter | RTX 5060 Laptop, Core Ultra 9 275HX, 32 GB |
| Blender 5.1.2 | O'rnatilgan. Buyruq orqali RTX'da bake va GLB eksport **sinaldi, ishladi** |
| Git, avtomat test, backend | Yo'q |

### Topilgan xatolar

| # | Xato | Qayerda | Oqibati |
|---|---|---|---|
| 1 | To'lov paytida xato bo'lsa tugma bloklanib qoladi (`finally` yo'q) | [ShopOverlay.tsx:660](src/ui/ShopOverlay.tsx:660) | Mijoz to'lay olmaydi |
| 2 | Katalog yuklanmasa xato ushlanmaydi | [App.tsx:89](src/App.tsx:89) | 3D zal umuman chiqmaydi |
| 3 | POS API kaliti brauzerdan yuboriladigan qilib yozilgan | [aynexPosStub.ts:28](src/integrations/aynexPosStub.ts:28) | Ulansa, kalitni istalgan odam ko'radi |
| 4 | Kompas sekundiga ~9 marta butun ilovani qayta chizdiradi | [App.tsx:319](src/App.tsx:319) | Mikro-qotishlar |
| 5 | Kg mahsulot faqat butun kg bilan qo'shiladi | [CartStore.ts:9](src/core/CartStore.ts:9) | 300 gramm olib bo'lmaydi; qoldiq 1.7 kg bo'lsa 2 kg sotiladi |
| 6 | "Olish" tez ikki marta bosilsa bitta mahsulot ikki marta qo'shilishi mumkin | [App.tsx:117](src/App.tsx:117) | Savat va polka mos kelmaydi |
| 7 | Hodisa tinglovchilari o'chirilmaydi | [InputManager.ts:129](src/player/InputManager.ts:129) | Qayta yaratilganda ikki marta ishlaydi |
| 8 | Mahsulot joyi kodga qattiq yozilgan | [StoreLayoutData.ts:171](src/r3f/StoreLayoutData.ts:171) | Ko'p mahsulotda ustma-ust tushadi |
| 9 | Yorug'lik fayli begona CDN'dan keladi (o'lchovda 1.2 soniya) | [CozyLightingAndFX.tsx:77](src/r3f/CozyLightingAndFX.tsx:77) | Yorug'lik ko'z oldida sakraydi |
| 10 | Chekdagi fiskal belgi tasodifiy son | `mockPosProvider.ts` | Demo uchun mayli, haqiqiy savdoda **mumkin emas** |

---

## 3. Jimirlashni yo'qotish

"Tasdiqlangan" degani kodda yoki ekranda ko'rildi. "Ehtimoliy" degani 0-bosqichda o'lchab isbotlanadi.

| Sabab | Daraja | Yechim |
|---|---|---|
| Yorug'lik CDN'dan kech kelib sakraydi | Tasdiqlangan | HDRI loyiha ichida; hammasi tayyor bo'lmaguncha yuklash ekrani |
| React'ning keraksiz qayta chizishi | Tasdiqlangan | Kompas, masofa, nishon `ref` orqali yangilanadi |
| Real vaqtdagi soya dog'lari (o'ng muzlatkich oldidagi yo'l-yo'l soya) | Tasdiqlangan | Soya Blender'da bake qilinadi; real soya faqat aravachada |
| Mayda chiziqlar titrashi: panjara shift, ramka, yorliq | Ehtimoliy, **yangi qora shiftda eng katta xavf** | MSAA 4x, mipmap, anisotropy 16; uzoqda panjara geometriya emas, tekstura |
| Yarim o'lchamli AO shovqini | Ehtimoliy | AO lightmap ichiga bake qilinadi, real AO faqat "Ultra"da |
| Ustma-ust yuzalar (z-fighting) | Ehtimoliy | Kamida 3 mm oraliq yoki `polygonOffset`; `near` 0.1 |
| Oynalar tartibi almashishi | Ehtimoliy | Qat'iy `renderOrder`, `depthWrite: false`, bitta oyna qatlami |
| Birinchi ko'rinishda shader qotishi | Ehtimoliy | `compileAsync` va teksturalarni oldindan GPU'ga yuklash |
| Sifat avtomat o'zgarganda miltillash | Oldini olish | Sifat faqat yuklashda yoki sozlamada o'zgaradi |

**Avtomat tekshiruv:** kamera qimirlamaganda ketma-ket 30 kadr olinadi, farq deyarli 0 bo'lishi shart. Keyin sekin burilishda shift va yorliqlar alohida tekshiriladi. Bu test har o'zgarishdan keyin ishlaydi.

---

## 4. Kutubxonalar

Versiyalar 2026-12-15 da npm'dan tekshirildi va bir-biriga mos.

| Kutubxona | Hozir → kerak | Nima uchun |
|---|---|---|
| `react`, `react-dom` | 18.3 → 19.3 | Yangi R3F talab qiladi |
| `three` | 0.170 → 0.187 | Render |
| `@react-three/fiber` | 8.18 → 9.8 | React bilan 3D |
| `@react-three/drei` | 9.122 → 10.7 | Tayyor yordamchilar |
| `@react-three/postprocessing`, `postprocessing` | 2.19 → 3.2; 6.39 qoladi | Bloom, rang, MSAA |
| `n8ao` | 1.10 → 2.1 | AO, faqat "Ultra" sifatda |
| `three-mesh-bvh` | → 0.10 | Mahsulotni aniq va tez nishonga olish |
| `zustand` | 5.1, bevosita qo'shiladi | Savat va holat, keraksiz qayta chizishsiz |
| `@gltf-transform/cli` | yangi, 4.5 | Model va teksturani siqish |
| `zod` | yangi, 4.6 | Katalog va buyurtmani tekshirish |
| `hono` | yangi, 5.0 | Backend (POS kaliti shu yerda turadi) |
| `vitest`, `@playwright/test` | yangi, 5.1 va 1.66 | Mantiq testi; brauzer va jimirlash testi |
| `vite-plugin-pwa` | yangi, 2.0 | Ikkinchi kirishda tez ochilish |

**Ataylab olinmaydi:**

- **Fizika dvigateli (Rapier):** do'kon uchun hozirgi to'qnashuv kodi yetadi.
- **WebGPU:** effekt kutubxonalarimiz WebGL2 uchun, telefonlarda ham WebGL2 ishonchliroq.
- **Vite 8 va TypeScript 7:** hozirgilari ishlaydi, bir vaqtda hammasini yangilash xato manbai.
- **Unity yoki Unreal:** brauzerda og'ir yuklanadi, mavjud kod tashlab yuboriladi.

---

## 5. Skilllar

`.agents/skills` ichida 249 ta skill bor, lekin **Claude Code ularni ko'rmayapti**: bu sessiya ro'yxatida `threejs-*` yo'q. Claude `.claude/skills` papkasini o'qiydi. Hammasini emas, faqat keraklilarini ko'chiramiz.

| Ish | Skill |
|---|---|
| Umumiy boshqaruv | `threejs-game-director` |
| Realistik grafika va baholash | `threejs-aaa-graphics-builder`, `threejs-materials-lighting` |
| Model yuklash | `threejs-gltf-loading` |
| Blender'da modellash | `scenario-blender-expert`, `scenario-blender-hard-surface`, `scenario-blender-geometry-nodes` |
| Material, UV, bake | `scenario-blender-texturing-shading`, `scenario-blender-uv-baking`, `scenario-blender-lighting-rendering` |
| Eksport | `scenario-blender-export` |
| Yurish, kamera, boshqaruv | `threejs-gameplay-systems`, `camera-systems`, `input-systems`, `game-feel` |
| Interfeys | `threejs-game-ui-designer` |
| Tezlik va xato qidirish | `threejs-debug-profiler`, `performance-optimization`, `systematic-debugging` |
| Savatni saqlash | `save-systems` |
| Test va nashr | `threejs-qa-release`, `adding-e2e-tests`, `visual-qa-testing` |
| Xavfsizlik | `auditing-security` |

**Pullik yoki API kalit talab qiladi, hozircha shart emas:** `threejs-3d-generator` (Tripo), `threejs-image-generator` (Gemini), `threejs-audio-generator` (ElevenLabs), `scenario-3d`, `scenario-textures` (Scenario).

Godot, Unity, Unreal, Roblox, Maya va ZBrush skilllari bu loyihaga kerak emas.

---

## 6. Blender: kerakmi va kim ulaydi?

**Kerak, va boshlash uchun sizdan hech narsa talab qilinmaydi.** Men Blender'ni Python skript bilan oynasiz ishlataman. Sinovda RTX 5060 orqali bake ham, GLB eksport ham o'tdi.

**Blender MCP ixtiyoriy.** U faqat modelni ochiq Blender oynasida jonli ko'rib, birga tuzatish uchun qulay. Xohlasangiz:

1. `uv` o'rnating (hozir kompyuterda yo'q):

```powershell
winget install --id=astral-sh.uv -e
```

2. Claude Code'ga ulang:

```powershell
claude mcp add blender uvx mcp-for-blender
```

3. Blender qo'shimchasini [loyiha yo'riqnomasi](https://github.com/ahujasid/blender-mcp) bo'yicha yoqing va Claude sessiyasini qayta oching.

Ogohlantirish: bu uchinchi tomon dasturi va Blender ichida istalgan Python kodini bajara oladi. Blender 5.1 bilan mosligi rasman yozilganini topmadim.

---

## 7. Bosqichlar

Har bosqich oxirida ishlaydigan versiya bo'ladi. "Tayyor" sharti bajarilmasa keyingisiga o'tilmaydi.

### 0-bosqich. Poydevor

- `git init`, `.gitignore` (`node_modules`, `dist`, `.env`, **`*.xlsx`**, chunki Excel'da tannarx bor).
- Kerakli skilllarni `.claude/skills` ga ko'chirish.
- 2-bo'limdagi 1, 2, 4, 6, 7-xatolarni tuzatish.
- Kutubxonalarni yangilash.
- FPS, kadr vaqti va jimirlash testini yozib, boshlang'ich natijani saqlash.

**Fayllar:** `package.json`, `src/App.tsx`, `src/player/InputManager.ts`, `src/ui/ShopOverlay.tsx`, yangi `tests/`.
**Tayyor:** testlar o'tadi, konsolda xato yo'q, o'yin avvalgidek ishlaydi.

### 1-bosqich. Namuna burchak: bitta kolbasa vitrinasi

1-rasmdagi vitrina to'liq sifatda: eman panel, qora ramka, surma eshik, 5 qavat, LED, narx yorliqlari, 10–12 xil mahsulot, oldida pol va tepasida shift bo'lagi.

**Fayllar:** `blender/build_shop.py` (yig'ish va yorug'lik hisobi), `fixtures.py` (vitrinalar), `front.py` (ko'cha), `products.py` va `skus.py` (mahsulotlar), `carcass.py` (osma go'sht), `public/assets/`, `src/scene/`.
**Tayyor:** rasm bilan yonma-yon qo'yilganda o'xshash, jimirlash testi o'tadi, telefonda ham ochiladi, **siz "ha, shunday" deysiz**.

### 2-bosqich. Butun zal

| Zona | Manba | Nima quriladi |
|---|---|---|
| Qobiq | 2, 3-rasm | Qora panjara shift, trek chiroqlar, marmarsimon pol, eman va kulrang devorlar |
| O'ng devor | 1, 3-rasm | Sut va kolbasa muzlatkichlari, devor ichida |
| Chap old | 2-rasm | Kassa, monitor, tuxum taxlamlari, quruq polka |
| Chap o'rta | 3-rasm | Qora oynali vitrina, egri oynali sovutkichlar, osma lampalar |
| Markaz | 3-rasm | Kichik stend, muzlatkich, qizil savatlar |
| Orqa | 3-rasm | Ko'k devor, naqshli kafel, non javoni |
| Mayda narsalar | 2, 3-rasm | Suv qadoqlari, soat, kameralar, konditsioner, chiqindi qutisi |

Yorug'lik Cycles'da lightmap'ga bake qilinadi. Yaltirash uchun zal ichidan olingan aks xaritalari ishlatiladi. Mahsulotlar har polka uchun bake qilingan yorug'lik qiymatini oladi.

**Fayllar:** `src/scene/Room.tsx`, `SlidingDoors.tsx`, `Street.tsx`, `ModelProducts.tsx`. Eski kassa va quruq polka hali `src/r3f/CozyFixtures.tsx` da.
**Tayyor:** 2 va 3-rasm nuqtasidan olingan skrinshot haqiqiy rasmga mos.

### 3-bosqich. Mahsulotlar va katalog

- `scripts/import-inventory.mjs`: Excel → `catalog.json`. **Tannarx ustuni olib tashlanadi**; manfiy qoldiq, narxsiz va kategoriyasiz mahsulotlar alohida ro'yxatga chiqadi.
- `planogram.json`: qaysi mahsulot qaysi polkada. Kodga tegmasdan o'zgartiriladi.
- Uch xil model:
  - **Qadoqli** (banka, shisha, quti): ~15 ta umumiy shakl va haqiqiy yorliq rasmi.
  - **Asosiy** (kolbasa, qazi, pishloq, go'sht): Blender'da alohida, har biridan 3–4 xil variant.
  - **Non, somsa, shirinlik:** Blender va fototekstura.
- Terilish ozgina notekis (burchak, oraliq), 1-rasmdagidek.
- Polkada avval 150–200 ta eng ko'p sotiladigan mahsulot; qolganlari qidiruv panelidan topiladi.

**Tayyor:** hech bir mahsulot ustma-ust emas, narxlar Excel bilan bir xil (avtomat test).

### 4-bosqich. Harakat va xarid

- Yurish qat'iy vaqt qadamida hisoblanadi va kadrlar orasida silliqlanadi.
- Surma eshik, sovuq havo effekti, mahsulotni qo'lga olib aylantirib ko'rish.
- **Og'irlik tanlash:** kg mahsulotda 100 g qadam, taxminiy narx ko'rinadi.
- Qidiruv: nom yoziladi, o'yin o'sha polkaga olib boradi.
- Savat brauzerda saqlanadi, sahifa yopilsa yo'qolmaydi.
- Telefon: joystik, katta tugmalar; 3D siz oddiy ro'yxat rejimi ham bo'ladi.
- Ovoz: oyoq, muzlatkich guvillashi, eshik, skaner.

**Fayllar:** `src/player/`, `src/core/CartStore.ts`, `src/ui/`, `src/audio/SoundManager.ts`.
**Tayyor:** kirish → 3 mahsulot → kassa → chek yo'li kompyuter va telefonda avtomat testdan o'tadi.

### 5-bosqich. Haqiqiy buyurtma

- `server/`: Aynex POS bilan faqat server gaplashadi, kalit `.env` da.
- Narx va jami summa **serverda qayta hisoblanadi**, brauzer yuborgan summaga ishonilmaydi.
- Har buyurtmada takrorlanmas kalit: ikki marta bosilsa ham bitta buyurtma.
- Internet uzilsa tushunarli xabar va qayta urinish.
- To'lov tizimi (Payme, Click yoki Uzum) va haqiqiy fiskal chek. Ulanmaguncha chekda **"DEMO"** yozuvi turadi.

**Tayyor:** sinov muhitida buyurtma POS'da ko'rinadi, qoldiq kamayadi, takror buyurtma o'tmaydi.

### 6-bosqich. Tashqi ko'rinish

Fasad (4-rasm): qizil peshlavha, ko'k tasma, zinapoya, panjara, avtomat eshik. O'yin ko'chadan boshlanadi, eshik ochilib ichkariga kiriladi. Qish rejimi: yengil qor. Kechki rejim: 2-rasmdagidek qorong'i ko'cha.

**Tayyor:** ko'chadan zalga yuklash ekranisiz o'tiladi.

### 7-bosqich. Tezlik, sinov, nashr

| Chegara | Kompyuter | O'rta telefon |
|---|---|---|
| FPS | barqaror 60 | barqaror 30 va undan yuqori |
| Draw call | 250 gacha | 120 gacha |
| Uchburchak | 800 000 gacha | 250 000 gacha |
| Birinchi yuklash | 15 MB gacha | 8 MB gacha |

- Uch sifat darajasi: Past, Yuqori, Ultra.
- Sinov: Chrome, Edge, Safari, haqiqiy Android va iPhone.
- 30 daqiqalik uzluksiz test: xotira o'smasligi kerak.
- Nashr: domen, HTTPS, xatolarni kuzatish.

---

## 8. Kim nima qiladi

### Men (Claude)

Hamma kod, Blender skriptlari, modellar, bake, optimizatsiya, testlar, backend, Excel importi va hujjatlar.

### Siz

| # | Nima kerak | Qachon | Bo'lmasa nima bo'ladi |
|---|---|---|---|
| 1 | Zal o'lchami: uzunlik, eni, shift balandligi, vitrina o'lchamlari | 1-bosqichgacha | Rasmlardan taxminlayman |
| 2 | 10–12 kolbasa rasmi: oldidan, yorug' joyda, yaqindan | 1-bosqich | O'xshash yorliq chizaman |
| 3 | Pol, eman panel va ko'k kafel: tikkasiga olingan yaqin rasm | 2-bosqichgacha | Bepul CC0 tekstura olaman |
| 4 | Chap devor, deli vitrina va orqa tomonning qo'shimcha rasmlari yoki 1–2 daqiqalik video | 2-bosqichgacha | Ko'rinmagan joylar taxminiy bo'ladi |
| 5 | OKA logotipi (SVG, AI yoki PDF) | 2-bosqich | Rasmdan qayta chizaman |
| 6 | 150–200 mahsulot rasmi | 3-bosqich | Umumiy qadoq ko'rinadi |
| 7 | Aynex POS API hujjati va sinov muhiti | 5-bosqich | Demo rejimda qoladi |
| 8 | Payme, Click yoki Uzum shartnomasi, fiskal modul | 5-bosqich | To'lov yoqilmaydi |
| 9 | Domen va hosting | 7-bosqich | Faqat kompyuteringizda ishlaydi |

API kalitlarni chatga yozmang: `.env` fayliga o'zingiz qo'yasiz.

### Sizdan javob kutayotgan savollar

Javob bo'lmasa, qavsdagi variant bilan ketaman.

1. Buyurtma yetkazib beriladimi yoki do'kondan olib ketiladimi? (Olib ketish)
2. Kg mahsulotda og'irlik farq qilsa narx qayta hisoblanadimi? (Ha, tortilgandan keyin)
3. O'yindagi "HALOL" yozuvi qolsinmi? Rasmlardagi peshlavhada u ko'rinmaydi. (Tasdiqlamaguningizcha olib tashlanadi)
4. Til faqat o'zbekchami? (O'zbekcha, keyin ruscha)

---

## 9. Asosiy xavflar

| Xavf | Chora |
|---|---|
| Qora panjara shift jimirlaydi | 1-bosqichda birinchi bo'lib sinaladi |
| Telefonda og'ir ishlaydi | Har bosqichda telefonda o'lchanadi, 3D siz rejim bor |
| Mahsulot rasmi kam | Eng ko'p sotiladiganidan boshlaymiz |
| Tannarx tashqariga chiqib ketadi | Import uni olib tashlaydi, Excel git va saytga kirmaydi |
| Noutbukda brauzer kuchsiz Intel grafikani ishlatadi (sinovda shunday bo'ldi) | Windows: Sozlamalar → Display → Graphics → brauzer → High performance |
| Uzoq ishlab, oxirida "bunday emas edi" chiqadi | 1-bosqich oxirida sizning tasdig'ingiz shart |

---

## 10. Birinchi qadam

0-bosqich, keyin 1-bosqich. Ikkalasi uchun ham sizdan hech narsa shart emas; 8-bo'limdagi 1 va 2-band bo'lsa, natija aniqroq chiqadi.

Men kodni tez yozaman, lekin umumiy muddatni bake, haqiqiy telefondagi sinov, sizdan keladigan rasmlar, POS hujjati va tasdiqlaringiz belgilaydi. Aniq muddatni 1-bosqich tugagach, haqiqiy natijaga qarab aytish to'g'ri bo'ladi.
