import type { LucideIcon } from 'lucide-react';
import {
  Braces,
  Calculator,
  CalendarDays,
  CalendarRange,
  Coins,
  FileStack,
  Languages,
  MapPinned,
  SquarePen,
  TextCursorInput,
  Users,
} from 'lucide-react';

export type ToolCategory = '文字' | '文檔' | '計算' | '時間' | '人文';

export interface ToolDefinition {
  id: string;
  name: string;
  english: string;
  description: string;
  path: string;
  category: ToolCategory;
  icon: LucideIcon;
  glyph: string;
  keywords: string[];
}

export const tools: ToolDefinition[] = [
  {
    id: 'convert',
    name: '中文繁簡轉換',
    english: 'Chinese Converter',
    description: '簡體、國標繁體、台灣繁體與香港繁體互轉，長文即時處理。',
    path: '/tools/chinese-converter',
    category: '文字',
    icon: Languages,
    glyph: '繁',
    keywords: ['簡體', '繁體', '台灣', '香港', 'OpenCC'],
  },
  {
    id: 'pdf',
    name: 'PDF 合併',
    english: 'PDF Merger',
    description: '將多份 PDF 依自訂順序合併，檔案全程留在你的裝置。',
    path: '/tools/pdf-merger',
    category: '文檔',
    icon: FileStack,
    glyph: '冊',
    keywords: ['pdf', '文件', '合併', 'merge'],
  },
  {
    id: 'markdown',
    name: 'Markdown 文案編輯',
    english: 'Markdown Studio',
    description: '雙欄即時預覽、快捷排版、自動保存，並可匯出 Markdown 或 HTML。',
    path: '/tools/markdown-editor',
    category: '文檔',
    icon: SquarePen,
    glyph: '文',
    keywords: ['markdown', '編輯', '文案', 'html', '寫作'],
  },
  {
    id: 'counter',
    name: '字數統計',
    english: 'Word Counter',
    description: '統計中文字、英文詞、字元、段落與預計閱讀時間。',
    path: '/tools/word-counter',
    category: '文字',
    icon: TextCursorInput,
    glyph: '數',
    keywords: ['字數', '詞數', '字符', '閱讀時間', '統計'],
  },
  {
    id: 'currency',
    name: '匯率換算',
    english: 'Currency Exchange',
    description: '常用貨幣即時換算，顯示匯率日期並保留離線參考匯率。',
    path: '/tools/currency-converter',
    category: '計算',
    icon: Coins,
    glyph: '兌',
    keywords: ['匯率', '貨幣', '英鎊', '人民幣', '日圓', '美金'],
  },
  {
    id: 'calculator',
    name: '計算器',
    english: 'Calculator',
    description: '支援四則運算、百分比、括號、乘方與鍵盤輸入。',
    path: '/tools/calculator',
    category: '計算',
    icon: Calculator,
    glyph: '算',
    keywords: ['計算', '算數', '數學', '加減乘除'],
  },
  {
    id: 'calendar',
    name: '朔閏表',
    english: 'New Moon & Leap-Month Table',
    description: '西元前221年至2200年的朔閏干支表：秦漢古曆復原（李忠林、陳垣殷曆）與張培瑜表並列，儒略曆、西曆互查，並檢索《資治通鑑》同期史事原文。',
    path: '/tools/calendar',
    category: '時間',
    icon: CalendarDays,
    glyph: '朔',
    keywords: ['朔閏', '干支', '儒略曆', '西曆', '資治通鑑', '閏月', '曆表', '陳垣'],
  },
  {
    id: 'yinli',
    name: '殷曆譜',
    english: 'Yinli Calendar',
    description: '董作賓《殷曆譜》數位化：古四分術月朔與董譜、斷代工程王年並列，檢索甲骨月食、邲其三卣等殷末卜辭與金文曆日。',
    path: '/tools/yinli',
    category: '時間',
    icon: CalendarRange,
    glyph: '殷',
    keywords: ['殷曆', '董作賓', '四分術', '甲骨', '金文', '月食', '周祭', '帝辛', '武丁'],
  },
  {
    id: 'ids',
    name: '中文拼字工具',
    english: 'Han Character Composer',
    description: '以 IDS 表意文字描述序列查字、拆字，並預覽部件組合結構。已移至獨立站點。',
    path: 'https://character.wenxuanxu.uk',
    category: '文字',
    icon: Braces,
    glyph: '字',
    keywords: ['漢字', '拼字', '拆字', '生僻字', 'IDS', '部件'],
  },
  {
    id: 'renwu',
    name: '先秦兩漢歷史人物索引',
    english: 'Historical Figures Index',
    description: '遍覽經傳、諸子與史書，人物、篇章、原文互證；同段共現原文可覽，懸停見小傳，同名異人分列。',
    path: '/tools/renwu',
    category: '人文',
    icon: Users,
    glyph: '人',
    keywords: ['先秦', '兩漢', '人物', '諸子', '史記', '漢書', '索引', '傳記'],
  },
  {
    id: 'diming',
    name: '先秦兩漢歷史地名庫',
    english: 'Historical Gazetteer',
    description: '以兩漢志為骨架，遍檢經傳與注疏：郡縣沿革、莽改更名、同名異地並見，原文引證互參。',
    path: '/tools/diming',
    category: '人文',
    icon: MapPinned,
    glyph: '地',
    keywords: ['先秦', '兩漢', '地名', '地理志', '郡國志', '水經注', '沿革', '莽改', '索引'],
  },
];
