import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';

const ChineseConverter = lazy(() => import('./pages/tools/ChineseConverter'));
const PdfMerger = lazy(() => import('./pages/tools/PdfMerger'));
const MarkdownEditor = lazy(() => import('./pages/tools/MarkdownEditor'));
const WordCounter = lazy(() => import('./pages/tools/WordCounter'));
const CurrencyConverter = lazy(() => import('./pages/tools/CurrencyConverter'));
const CalculatorTool = lazy(() => import('./pages/tools/CalculatorTool'));
const CalendarTool = lazy(() => import('./pages/tools/CalendarTool'));
const YinliTool = lazy(() => import('./pages/tools/YinliTool'));
const RenwuIndex = lazy(() => import('./pages/tools/RenwuIndex'));
const RenwuPerson = lazy(() => import('./pages/tools/RenwuPerson'));
const RenwuDoc = lazy(() => import('./pages/tools/RenwuDoc'));
const RenwuUncertain = lazy(() => import('./pages/tools/RenwuUncertain'));
const DimingIndex = lazy(() => import('./pages/tools/DimingIndex'));
const DimingPlace = lazy(() => import('./pages/tools/DimingPlace'));

function ExternalRedirect({ url }: { url: string }) {
  useEffect(() => {
    window.location.replace(url);
  }, [url]);
  return <div className="page-loading"><span /> 正在前往 {url.replace(/^https?:\/\//, '')}……</div>;
}

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<div className="page-loading"><span /> 正在從口袋取出工具……</div>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tools/chinese-converter" element={<ChineseConverter />} />
          <Route path="/tools/pdf-merger" element={<PdfMerger />} />
          <Route path="/tools/markdown-editor" element={<MarkdownEditor />} />
          <Route path="/tools/word-counter" element={<WordCounter />} />
          <Route path="/tools/currency-converter" element={<CurrencyConverter />} />
          <Route path="/tools/calculator" element={<CalculatorTool />} />
          <Route path="/tools/calendar" element={<CalendarTool />} />
          <Route path="/tools/yinli" element={<YinliTool />} />
          <Route path="/tools/chinese-composer" element={<ExternalRedirect url="https://character.wenxuanxu.uk" />} />
          <Route path="/tools/renwu" element={<RenwuIndex />} />
          <Route path="/tools/renwu/p/:id" element={<RenwuPerson />} />
          <Route path="/tools/renwu/d/:docId" element={<RenwuDoc />} />
          <Route path="/tools/renwu/u/:uid" element={<RenwuUncertain />} />
          <Route path="/tools/diming" element={<DimingIndex />} />
          <Route path="/tools/diming/g/:id" element={<DimingPlace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
