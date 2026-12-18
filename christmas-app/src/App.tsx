import React, { Suspense, lazy } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useMe } from './auth';
import { configured } from './lib';
import { Snow, TopBar, Loading } from './components/UI';
import Login from './pages/Login';
import Village from './pages/Village';

const Ornaments = lazy(() => import('./pages/Ornaments').then((m) => ({ default: m.OrnamentList })));
const OrnamentEditor = lazy(() => import('./pages/Ornaments').then((m) => ({ default: m.OrnamentEditor })));
const LetterList = lazy(() => import('./pages/Letters').then((m) => ({ default: m.LetterList })));
const LetterEditor = lazy(() => import('./pages/Letters').then((m) => ({ default: m.LetterEditor })));
const Santa = lazy(() => import('./pages/SantaFuture').then((m) => ({ default: m.Santa })));
const Future = lazy(() => import('./pages/SantaFuture').then((m) => ({ default: m.Future })));
const Mailbox = lazy(() => import('./pages/Mailbox'));
const TreeView = lazy(() => import('./pages/TreeView'));
const Album = lazy(() => import('./pages/Album'));
const Status = lazy(() => import('./pages/Status').then((m) => ({ default: m.Status })));
const Finale = lazy(() => import('./pages/Status').then((m) => ({ default: m.Finale })));
const Admin = lazy(() => import('./pages/Admin'));

class Boundary extends React.Component<{ children: React.ReactNode }, { err: string | null }> {
  state = { err: null as string | null };
  static getDerivedStateFromError(e: any) { return { err: String(e?.message || e) }; }
  componentDidCatch(e: any) { console.error(e); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <main className="page center">
        <h1 className="page-title">잠깐 문제가 생겼어요</h1>
        <p className="page-sub" style={{ margin: '0 auto 20px' }}>작성하던 내용은 자동 저장되어 있어요. 새로고침하면 대부분 바로 돌아와요.</p>
        <button className="btn primary" onClick={() => { location.hash = '#/'; location.reload(); }}>새로고침하기</button>
      </main>
    );
  }
}

function NotConfigured() {
  return (
    <div className="login-wrap">
      <Snow />
      <div className="login-card paper">
        <div className="eyebrow dark">CODEIT PRODUCT DESIGN · 12TH</div>
        <h1 className="serif login-title">Dear, Our Christmas</h1>
        <p className="login-sub">크리스마스 마을을 준비하고 있어요. 곧 문이 열려요.</p>
        <p className="tiny muted">관리자 안내: <b>christmas/config.js</b>에 Supabase 주소와 anon 키를 넣으면 이 화면이 로그인 화면으로 바뀌어요.</p>
      </div>
    </div>
  );
}

// 로그인 후 나머지 화면 코드를 미리 받아 두어 화면 전환이 끊기지 않게 해요
const preload = () => Promise.all([import('./pages/Ornaments'), import('./pages/Letters'), import('./pages/SantaFuture'), import('./pages/Mailbox'), import('./pages/TreeView'), import('./pages/Album'), import('./pages/Status')]).catch(() => {});

function Shell() {
  const { me, loading } = useMe();
  const location = useLocation();
  if (!configured) return <NotConfigured />;
  if (loading) return <div className="boot"><Snow /><Loading text="크리스마스 마을로 가는 중…" /></div>;
  if (!me) return <Login />;
  if (typeof window !== 'undefined') setTimeout(preload, 500);
  return (
    <>
      <Snow count={60} />
      <TopBar />
      <Boundary>
        <Suspense fallback={<Loading />}>
          <Routes key={location.pathname}>
            <Route path="/" element={<Village />} />
            <Route path="/ornaments" element={<Ornaments />} />
            <Route path="/ornaments/:kind" element={<OrnamentEditor />} />
            <Route path="/letters" element={<LetterList />} />
            <Route path="/letters/:id" element={<LetterEditor />} />
            <Route path="/santa" element={<Santa />} />
            <Route path="/future" element={<Future />} />
            <Route path="/mailbox" element={<Mailbox />} />
            <Route path="/tree" element={<TreeView />} />
            <Route path="/album" element={<Album />} />
            <Route path="/status" element={<Status />} />
            <Route path="/finale" element={<Finale />} />
            <Route path="/admin" element={me.role === 'admin' ? <Admin /> : <Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </Boundary>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <HashRouter><Shell /></HashRouter>
    </AuthProvider>
  );
}
