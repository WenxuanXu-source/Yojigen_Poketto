// 先秦兩漢歷史人物索引 — 文獻清單（分類依 ctext.org「先秦兩漢」部類）
// ws：維基文庫標題前綴；era：內容所涉年代（天文紀年，供消歧用）
export const CATEGORY_ORDER = ['儒家', '經傳', '道家', '墨家', '法家', '名家', '兵家', '縱橫家', '雜家', '史書', '詩歌', '小說家'];

export const WORKS = [
  // 儒家
  { id: 'lunyu', name: '論語', cat: '儒家', ws: '論語', era: [-551, -479], skip: ['知道'] },
  { id: 'mengzi', name: '孟子', cat: '儒家', ws: '孟子', era: [-372, -289] },
  { id: 'xunzi', name: '荀子', cat: '儒家', ws: '荀子', era: [-313, -238] },
  { id: 'xiaojing', name: '孝經', cat: '儒家', ws: '孝經', era: [-480, -450] },
  { id: 'jiayu', name: '孔子家語', cat: '儒家', ws: '孔子家語', era: [-551, -479] },
  { id: 'yanzi', name: '晏子春秋', cat: '儒家', ws: '晏子春秋', era: [-590, -500] },
  { id: 'xinshu', name: '新書', cat: '儒家', ws: '新書', era: [-200, -168] },
  { id: 'xinxu', name: '新序', cat: '儒家', ws: '新序', era: [-79, -6] },
  { id: 'shuoyuan', name: '說苑', cat: '儒家', ws: '說苑', era: [-79, -6] },
  { id: 'fanlu', name: '春秋繁露', cat: '儒家', ws: '春秋繁露', era: [-179, -104] },
  { id: 'yantielun', name: '鹽鐵論', cat: '儒家', ws: '鹽鐵論', era: [-81, -81] },
  { id: 'fayan', name: '法言', cat: '儒家', ws: '法言', era: [-53, 18] },
  { id: 'qianfulun', name: '潛夫論', cat: '儒家', ws: '潛夫論', era: [25, 150] },
  { id: 'shenjian', name: '申鑒', cat: '儒家', ws: '申鑒', era: [150, 200] },
  { id: 'zhonglun', name: '中論', cat: '儒家', ws: '中論', era: [170, 217] },
  { id: 'lunheng', name: '論衡', cat: '儒家', ws: '論衡', era: [27, 97] },
  { id: 'baihutong', name: '白虎通義', cat: '儒家', ws: '白虎通義', era: [79, 79] },
  // 經傳
  { id: 'zhouyi', name: '周易', cat: '經傳', ws: '周易', era: [-1100, -200] },
  { id: 'shangshu', name: '尚書', cat: '經傳', ws: '尚書', era: [-2000, -600] },
  { id: 'shijing', name: '詩經', cat: '經傳', ws: '詩經', era: [-1000, -600] },
  { id: 'zhouli', name: '周禮', cat: '經傳', ws: '周禮', era: [-300, -200] },
  { id: 'yili', name: '儀禮', cat: '經傳', ws: '儀禮', era: [-500, -300] },
  { id: 'liji', name: '禮記', cat: '經傳', ws: '禮記', era: [-300, -100] },
  { id: 'zuozhuan', name: '春秋左氏傳', cat: '經傳', ws: '春秋左氏傳', era: [-722, -468] },
  { id: 'gongyang', name: '春秋公羊傳', cat: '經傳', ws: '春秋公羊傳', era: [-722, -481] },
  { id: 'guliang', name: '春秋穀梁傳', cat: '經傳', ws: '春秋穀梁傳', era: [-722, -481] },
  { id: 'erya', name: '爾雅', cat: '經傳', ws: '爾雅', era: [-300, -200] },
  // 道家
  { id: 'laozi', name: '老子', cat: '道家', ws: '老子', era: [-571, -471] },
  { id: 'zhuangzi', name: '莊子', cat: '道家', ws: '莊子', era: [-369, -286] },
  { id: 'liezi', name: '列子', cat: '道家', ws: '列子', era: [-450, -375] },
  // 墨家
  { id: 'mozi', name: '墨子', cat: '墨家', ws: '墨子', era: [-470, -391] },
  // 法家
  { id: 'hanfeizi', name: '韓非子', cat: '法家', ws: '韓非子', era: [-280, -233] },
  { id: 'shangjunshu', name: '商君書', cat: '法家', ws: '商君書', era: [-390, -338] },
  { id: 'guanzi', name: '管子', cat: '法家', ws: '管子', era: [-685, -645] },
  { id: 'shenzi', name: '慎子', cat: '法家', ws: '慎子', era: [-395, -315] },
  { id: 'dengxizi', name: '鄧析子', cat: '法家', ws: '鄧析子', era: [-545, -501] },
  // 名家
  { id: 'gongsunlongzi', name: '公孫龍子', cat: '名家', ws: '公孫龍子', era: [-320, -250] },
  { id: 'yinwenzi', name: '尹文子', cat: '名家', ws: '尹文子', era: [-360, -280] },
  // 兵家
  { id: 'sunzi', name: '孫子兵法', cat: '兵家', ws: '孫子兵法', era: [-544, -496] },
  { id: 'wuzi', name: '吳子', cat: '兵家', ws: '吳子', era: [-440, -381] },
  { id: 'simafa', name: '司馬法', cat: '兵家', ws: '司馬法', era: [-400, -300] },
  { id: 'liutao', name: '六韜', cat: '兵家', ws: '六韜', era: [-1100, -300] },
  { id: 'weiliaozi', name: '尉繚子', cat: '兵家', ws: '尉繚子', era: [-334, -317] },
  { id: 'sanlue', name: '三略', cat: '兵家', ws: '三略', era: [-200, -100] },
  { id: 'sunbin', name: '孫臏兵法', cat: '兵家', ws: '孫臏兵法', era: [-382, -316] },
  // 縱橫家
  { id: 'guiguzi', name: '鬼谷子', cat: '縱橫家', ws: '鬼谷子', era: [-400, -270] },
  // 雜家
  { id: 'lvshi', name: '呂氏春秋', cat: '雜家', ws: '呂氏春秋', era: [-239, -239] },
  { id: 'huainanzi', name: '淮南子', cat: '雜家', ws: '淮南子', era: [-139, -139] },
  // 史書
  { id: 'guoyu', name: '國語', cat: '史書', ws: '國語', era: [-990, -453] },
  { id: 'zhanguoce', name: '戰國策', cat: '史書', ws: '戰國策', era: [-454, -221] },
  { id: 'shiji', name: '史記', cat: '史書', ws: '史記', era: [-2698, -90] },
  { id: 'hanshu', name: '漢書', cat: '史書', ws: '漢書', era: [-256, 23] },
  { id: 'houhanshu', name: '後漢書', cat: '史書', ws: '後漢書', era: [25, 220] },
  { id: 'yizhoushu', name: '逸周書', cat: '史書', ws: '逸周書', era: [-1100, -300] },
  { id: 'wuyue', name: '吳越春秋', cat: '史書', ws: '吳越春秋', era: [-500, -473] },
  { id: 'yuejue', name: '越絕書', cat: '史書', ws: '越絕書', era: [-500, -473] },
  // 詩歌
  { id: 'chuci', name: '楚辭', cat: '詩歌', ws: '楚辭', era: [-340, -200] },
  // 小說家
  { id: 'shanhaijing', name: '山海經', cat: '小說家', ws: '山海經', era: [-400, -200] },
  { id: 'mutianzi', name: '穆天子傳', cat: '小說家', ws: '穆天子傳', era: [-1000, -900] },
];
