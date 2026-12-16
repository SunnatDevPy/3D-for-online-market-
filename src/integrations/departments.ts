import type { ProductCategory, ProductDTO, ProductShape } from './posContract';

/**
 * Dairy, cheese, freezers and raw meat: names, articles, PLU codes and selling prices from the
 * inventory of 15.12.2026. Where the inventory shows less than 10 (or a negative number), the stock
 * here is a demo value of 12, until the real POS answers.
 */
type Row = [
  category: ProductCategory,
  label: string,
  sku: string,
  plu: string,
  /** mesh in public/assets/products.glb */
  model: string,
  shape: ProductShape,
  name: string,
  price: number,
  unit: ProductDTO['unit'],
  stock: number,
  color: string
];

// prettier-ignore
const ROWS: Row[] = [
  // Sut mahsulotlari
  ['xolodilnik', 'Sut mahsulotlari', '12759', '6465', 'm_minsk32', 'carton', 'Sut Minskaya marka 3.2% 1 L', 22000, 'dona', 12, '#eef0f2'],
  ['xolodilnik', 'Sut mahsulotlari', '12757', '6434', 'm_minsk15', 'carton', 'Sut Minskaya marka 1.5% 1 L', 18000, 'dona', 11, '#eef0f2'],
  ['xolodilnik', 'Sut mahsulotlari', '10906', '4917', 'm_savushkin', 'carton', 'Sut Savushkin 3.1% 1 L', 20000, 'dona', 11, '#f0f0ec'],
  ['xolodilnik', 'Sut mahsulotlari', '11823', '1543', 'm_pegah', 'carton', 'Sut Pegah 3% 1 L', 16000, 'dona', 13, '#ecf0f4'],
  ['xolodilnik', 'Sut mahsulotlari', '11149', '5538', 'm_lacfree', 'carton', 'Sut laktozasiz Sutach 1 L', 23000, 'dona', 12, '#eceef4'],
  ['xolodilnik', 'Sut mahsulotlari', '11105', '1700', 'm_milkhouse', 'carton', 'Sut Milk House 2% 1 L', 18000, 'dona', 10, '#f0eee6'],
  ['xolodilnik', 'Sut mahsulotlari', '12845', '2711', 'b_kefir', 'bottle', 'Kefir Bomazza 2.5% 900 ml', 18000, 'dona', 12, '#f2f2ee'],
  ['xolodilnik', 'Sut mahsulotlari', '11629', '1558', 'b_mari', 'bottle', 'Sut Mari Moloko 350 g', 14000, 'dona', 13, '#f2f0e8'],
  ['xolodilnik', 'Sut mahsulotlari', '11197', '2407', 'b_ermigurt', 'bottle', 'Ermigurt yogurt 290 g', 18000, 'dona', 12, '#f0e2e2'],
  ['xolodilnik', 'Sut mahsulotlari', '13174', '5931', 'b_danone_q', 'bottle', 'Danone qulupnayli yogurt 270 g', 12000, 'dona', 12, '#f4d6da'],
  ['xolodilnik', 'Sut mahsulotlari', '13173', '5948', 'b_danone_b', 'bottle', 'Danone bananli yogurt 270 g', 12000, 'dona', 12, '#f6eaba'],
  ['xolodilnik', 'Sut mahsulotlari', '13271', '209', 'b_esse', 'bottle', 'Esse qulupnayli yogurt 280 g', 10000, 'dona', 12, '#f2ced4'],
  ['xolodilnik', 'Sut mahsulotlari', '11577', '2655', 'b_actimel', 'bottle', 'Actimel yogurt 95 g', 10000, 'dona', 24, '#f4f4f4'],
  ['xolodilnik', 'Sut mahsulotlari', '10477', '809', 'c_smetana_pm', 'cup', 'Smetana Pure Milky 20% 350 g', 24000, 'dona', 12, '#f4f4f0'],
  ['xolodilnik', 'Sut mahsulotlari', '13097', '1555', 'c_smetana_pr', 'cup', 'Smetana Prezident 15% 200 g', 16000, 'dona', 12, '#eef0f6'],
  ['xolodilnik', 'Sut mahsulotlari', '11046', '11046', 'c_qaymoq_uy', 'cup', "Uy qaymog'i 400 g", 35000, 'dona', 16, '#f6f2e6'],
  ['xolodilnik', 'Sut mahsulotlari', '12853', '196', 'j_qaymoq', 'jar', 'Qaymoq Xilol 400 g', 35000, 'dona', 10, '#f4eede'],
  ['xolodilnik', 'Sut mahsulotlari', '13178', '328', 'c_samiya', 'cup', 'Samiya bananli yogurt 200 g', 12000, 'dona', 12, '#f6e8aa'],
  ['xolodilnik', 'Sut mahsulotlari', '12653', '2902', 'c_bomazza', 'cup', 'Bomazza yogurt 200 g', 14000, 'dona', 12, '#f0f2f6'],
  ['xolodilnik', 'Sut mahsulotlari', '11715', '1497', 'c_grek', 'cup', 'Grek yogurti New Team 330 g', 20000, 'dona', 12, '#ecf2f8'],
  ['xolodilnik', 'Sut mahsulotlari', '10088', '205', 't_tvorog', 'box', 'Tvorog pastasi Molochniy Kray 400 g', 20000, 'dona', 55, '#f4f4f0'],
  ['xolodilnik', 'Sut mahsulotlari', '10343', '2224', 't_viola4', 'box', 'Viola pishloq Svalya 400 g', 58000, 'dona', 12, '#eef0f6'],
  ['xolodilnik', 'Sut mahsulotlari', '10341', '2217', 't_viola2', 'box', 'Viola pishloq Svalya 200 g', 32000, 'dona', 18, '#eef0f6'],
  ['xolodilnik', 'Sut mahsulotlari', '11874', '4641', 't_sutach', 'box', 'Labne pishloq Sutach 400 g', 55000, 'dona', 12, '#f2f2f2'],
  ['xolodilnik', 'Sut mahsulotlari', '12624', '4444', 't_palood', 'box', 'Palood pishloq pastasi 250 g', 22000, 'dona', 14, '#f2f2f2'],
  ['xolodilnik', 'Sut mahsulotlari', '12024', '8972', 's_svalya', 'box', "Saryog' Svalya 82% 1 kg", 165000, 'dona', 17, '#f0de78'],
  ['xolodilnik', 'Sut mahsulotlari', '11832', '9452', 's_brest', 'box', "Saryog' Brest-Litovsk 82.5% 360 g", 70000, 'dona', 31, '#ece2be'],
  ['xolodilnik', 'Sut mahsulotlari', '11252', '4405', 's_lurpak', 'box', "Saryog' Lurpak 400 g", 110000, 'dona', 27, '#ced4d8'],
  ['xolodilnik', 'Sut mahsulotlari', '11641', '8212', 's_anchor', 'box', "Saryog' Anchor 500 g", 100000, 'dona', 12, '#eccc3c'],
  // Ichimliklar
  ['xolodilnik', 'Ichimliklar', '13047', '1339', 'm_sharbat', 'carton', 'Chortoq anor sharbati 1 L', 30000, 'dona', 12, '#96182c'],
  ['xolodilnik', 'Ichimliklar', '13248', '2513', 'd_kola', 'can', 'Sariyer Kola 330 ml', 12000, 'dona', 11, '#781016'],
  ['xolodilnik', 'Ichimliklar', '13246', '2490', 'd_orange', 'can', 'Sariyer Orange 330 ml', 12000, 'dona', 21, '#ec7814'],
  ['xolodilnik', 'Ichimliklar', '10761', '11', 'd_chortoq', 'bottle', 'Chortoq mineral suv 0.5 L', 13000, 'dona', 21, '#2c5c3e'],
  ['xolodilnik', 'Ichimliklar', '12430', '1346', 'd_borjomi', 'bottle', 'Borjomi 0.5 L', 18000, 'dona', 11, '#467c74'],
  // Sirlar
  ['sirlar', 'Sirlar', '10150', '71', 'ch_svalya', 'cheese_wedge', 'Svalya pishloq 45-50%', 140000, 'kg', 98, '#ecba46'],
  ['sirlar', 'Sirlar', '10165', '80', 'ch_alisa', 'cheese_wedge', 'Alisa pishloq', 145000, 'kg', 69, '#e8ac3a'],
  ['sirlar', 'Sirlar', '10152', '72', 'ch_gauda', 'cheese_wedge', 'Gauda Friendship pishloq', 140000, 'kg', 28, '#eeb230'],
  ['sirlar', 'Sirlar', '10421', '10421', 'ch_masdam', 'cheese_wedge', 'Masdam pishloq', 165000, 'kg', 12, '#f0ca60'],
  ['sirlar', 'Sirlar', '11563', '11563', 'ch_marmar', 'cheese_wedge', 'Marmar pishloq 45%', 125000, 'kg', 13, '#e8b04e'],
  ['sirlar', 'Sirlar', '10704', '82', 'ch_goroden', 'cheese_wedge', 'Goroden pishloq', 125000, 'kg', 17, '#f0ce70'],
  ['sirlar', 'Sirlar', '12005', '12005', 'ch_lamber', 'cheese_wheel', 'Lamber pishloq', 240000, 'kg', 12, '#ce2c22'],
  ['sirlar', 'Sirlar', '10445', '10445', 'ch_prints', 'cheese_wheel', 'Chorniy Prints pishloq', 145000, 'kg', 27, '#221e1e'],
  ['sirlar', 'Sirlar', '13093', '13093', 'ch_oskar', 'cheese_wheel', 'Oskar mramor pishloq', 115000, 'kg', 12, '#de802c'],
  ['sirlar', 'Sirlar', '12519', '12519', 'ch_belovej', 'cheese_wheel', 'Belovejskiy Malber pishloq', 165000, 'kg', 12, '#e2aa3a'],
  ['sirlar', 'Sirlar', '12728', '689', 'ch_svalya_g', 'cheese_wheel', 'Svalya Gurmanam pishloq', 160000, 'kg', 12, '#ecbe3e'],
  ['sirlar', 'Sirlar', '13136', '13136', 'ch_komo', 'cheese_wedge', 'Komo Gauda brus 45%', 215000, 'kg', 12, '#eeba3e'],
  ['sirlar', 'Sirlar', '10058', '70', 'ch_brinza', 'cheese_wedge', 'Uy brinzasi Ibragimov', 90000, 'kg', 12, '#f0eee4'],
  ['sirlar', 'Sirlar', '10494', '6069', 'ch_litov', 'box', 'Svalya Litovskiy 45% 350 g', 60000, 'dona', 29, '#eec65a'],
  ['sirlar', 'Sirlar', '10690', '8531', 'ch_narezka', 'box', 'Svalya Gurmanam kesilgan 180 g', 35000, 'dona', 83, '#f0ce68'],
  ['sirlar', 'Sirlar', '11240', '5265', 'ch_brest', 'box', 'Brest-Litovsk slivochniy 50% 200 g', 35000, 'dona', 12, '#eecc6e'],
  ['sirlar', 'Sirlar', '11930', '9071', 'ch_drujba', 'box', 'Drujba eritilgan pishloq 90 g', 10000, 'dona', 28, '#e0e2e4'],
  ['sirlar', 'Sirlar', '12927', '2658', 'ch_mazzor', 'box', 'Mazzor mozzarella 400 g', 60000, 'dona', 12, '#f2f2ee'],
  ['sirlar', 'Sirlar', '13005', '13005', 'cut_orex', 'cheese_wedge', "Yong'oqli pishloq 50%", 160000, 'kg', 12, '#deba78'],
  ['sirlar', 'Sirlar', '10133', '1823', 'cut_brie', 'cheese_wheel', 'Brie Kaserei Champignon 125 g', 40000, 'dona', 12, '#f0ece0'],
  ['sirlar', 'Sirlar', '10712', '8092', 'cut_babybel', 'cheese_wheel', 'Babybel pishloq 36 dona (quti)', 360000, 'dona', 12, '#ba181e'],
  ['sirlar', 'Sirlar', '13091', '13091', 'cut_setis', 'jar', 'Setis pishloqli qalampir', 250000, 'kg', 16, '#5c7430'],
  // Marinad go'shtlar
  ['morozilnik', "Marinad go'shtlar", '10811', '85', 'fz_virezka', 'meat_tray', 'Mol virezka marinad (80/20)', 230000, 'kg', 20, '#962e1c'],
  ['morozilnik', "Marinad go'shtlar", '10253', '97', 'fz_moljaz', 'meat_tray', 'Mol jaz marinad (80/20)', 210000, 'kg', 12, '#a43e22'],
  ['morozilnik', "Marinad go'shtlar", '10254', '98', 'fz_qoyjaz', 'meat_tray', "Qo'y jaz marinad (80/20)", 230000, 'kg', 19, '#aa4a2c'],
  ['morozilnik', "Marinad go'shtlar", '12577', '12577', 'fz_qoyjaz2', 'meat_tray', "Qo'y jaz dumbasiz marinad", 250000, 'kg', 12, '#963424'],
  ['morozilnik', "Marinad go'shtlar", '10255', '94', 'fz_qiyma', 'meat_tray', 'Qiyma marinad', 110000, 'kg', 93, '#9e3e2e'],
  ['morozilnik', "Marinad go'shtlar", '10192', '95', 'fz_boldir', 'meat_tray', 'Tovuq boldir marinad', 72000, 'kg', 12, '#ce7834'],
  ['morozilnik', "Marinad go'shtlar", '10191', '96', 'fz_qanot', 'meat_tray', 'Tovuq qanot marinad', 65000, 'kg', 17, '#d68638'],
  ['morozilnik', "Marinad go'shtlar", '12772', '12772', 'fz_ribay', 'meat_tray', 'Ribay steyk (1 dona paket)', 105000, 'dona', 12, '#922422'],
  // Yarim tayyor mahsulotlar
  ['morozilnik', 'Yarim tayyor mahsulotlar', '10334', '10334', 'fz_chuchvara', 'frozen_pack', 'Xom chuchvara 500 g', 70000, 'dona', 32, '#ecdec4'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '12558', '12558', 'fz_manti', 'frozen_pack', "Go'shtli manti Nafis", 80000, 'dona', 12, '#eadac0'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '11906', '11906', 'fz_somsa', 'frozen_pack', "Tugunli go'shtli somsa Nafis 1 kg", 85000, 'dona', 12, '#e2ba76'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '12806', '12806', 'fz_nagetsi', 'frozen_pack', 'Nagetsi Nafis 300 g', 45000, 'dona', 12, '#d6903e'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '10509', '10509', 'fz_teftel', 'frozen_pack', 'Teftel Nafis', 70000, 'dona', 12, '#965c3e'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '11116', '11116', 'fz_frikadelka', 'frozen_pack', 'Frikadelka Nafis 300 g', 75000, 'dona', 10, '#a47054'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '10633', '10633', 'fz_dolma', 'frozen_pack', "Karam do'lma Nafis", 75000, 'dona', 10, '#80864a'],
  ['morozilnik', 'Yarim tayyor mahsulotlar', '12601', '12601', 'fz_sirniki', 'frozen_pack', 'Sirniki Nafis', 50000, 'dona', 12, '#e6c482'],
  // Xom go'sht va baliq
  ['gosht', "Xom go'sht va baliq", '10998', '64', 'g_sarpanja', 'meat_tray', 'Sarpanja lahm (mol)', 188000, 'kg', 12, '#962a28'],
  ['gosht', "Xom go'sht va baliq", '10310', '10310', 'g_bonfile', 'meat_tray', 'Bon file (mol)', 280000, 'kg', 12, '#8c2222'],
  ['gosht', "Xom go'sht va baliq", '10523', '60', 'g_tashqison', 'meat_tray', 'Tashqi son (mol)', 188000, 'kg', 12, '#922626'],
  ['gosht', "Xom go'sht va baliq", '10562', '62', 'g_qollahm', 'meat_tray', "Mol qo'l lahm", 188000, 'kg', 12, '#9c2e2c'],
  ['gosht', "Xom go'sht va baliq", '11509', '57', 'g_shponder', 'meat_tray', "Mol shponder, qovurg'a to'sh", 125000, 'kg', 12, '#aa3e36'],
  ['gosht', "Xom go'sht va baliq", '10560', '88', 'g_qiyma', 'meat_tray', 'Mol qiyma', 165000, 'kg', 12, '#b0423c'],
  ['gosht', "Xom go'sht va baliq", '10169', '89', 'g_kareyka', 'meat_tray', "Qo'y kareyka", 185000, 'kg', 12, '#b04840'],
  ['gosht', "Xom go'sht va baliq", '10183', '65', 'g_qoyson', 'meat_tray', "Qo'y son", 185000, 'kg', 12, '#a83e38'],
  ['gosht', "Xom go'sht va baliq", '10170', '87', 'g_dumba', 'meat_tray', "Qo'y dumba", 140000, 'kg', 18, '#f0e2ce'],
  ['gosht', "Xom go'sht va baliq", '10172', '92', 'g_tovuqfile', 'meat_tray', 'Tovuq file Dilshod', 52000, 'kg', 12, '#eab2a0'],
  ['gosht', "Xom go'sht va baliq", '10248', '10248', 'g_tovuq', 'meat_tray', "Uy tovug'i", 95000, 'kg', 18, '#e8c4a0'],
  ['gosht', "Xom go'sht va baliq", '12921', '12921', 'f_losos', 'fish', 'Losos dudlangan', 400000, 'kg', 26, '#e46e3e'],
  ['gosht', "Xom go'sht va baliq", '12965', '12965', 'f_skumbriya', 'fish', 'Skumbriya dudlangan', 220000, 'kg', 23, '#967c48'],
];

export const DEPARTMENT_PRODUCTS: ProductDTO[] = ROWS.map(
  ([category, categoryLabel, sku, plu, model, shape, name, price, unit, stock, color]) => ({
    id: `oka-${sku}`,
    sku,
    plu,
    barcode: sku + plu.padStart(4, '0').slice(-4),
    name,
    category,
    categoryLabel,
    price,
    currency: 'UZS',
    unit,
    stock,
    shelfZone: category,
    visual: {
      model,
      shape,
      primaryColor: color,
      secondaryColor: '#1e293b',
      accentColor: '#fef3c7',
      labelTitle: name.toUpperCase(),
      labelSubtitle: ''
    }
  })
);
