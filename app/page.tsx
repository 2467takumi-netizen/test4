'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabaseClient';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [appState, setAppState] = useState<
    'loading' | 'auth' | 'nickname-setup' | 'main'
  >('loading');

  // UI状態管理
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // スマホ用サイドバー開閉
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProject, setSelectedProject] = useState<any>(null);
  const [projectMembers, setProjectMembers] = useState<any[]>([]);
  const [subFolders, setSubFolders] = useState<any[]>([]);
  const [currentSub, setCurrentSub] = useState<any>(null);
  const [todos, setTodos] = useState<any[]>([]);
  const [projectRole, setProjectRole] = useState('一般');

  const [isMyTasksMode, setIsMyTasksMode] = useState(false);
  const [myAllTasks, setMyAllTasks] = useState<any[]>([]);

  // 入力フォーム用
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newTask, setNewTask] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');

  // --- 1. 認証・フロー制御 (会員登録を必須にする) ---
  const checkFlow = useCallback(async (authUser: any) => {
    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .single();
    if (!prof || !prof.nickname) {
      setAppState('nickname-setup');
    } else {
      setProfile(prof);
      setNicknameInput(prof.nickname);
      setAppState('main');
      fetchProjects(authUser.id);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user);
        checkFlow(session.user);
      } else {
        setAppState('auth'); // 未ログインなら認証画面へ
      }
    });
  }, [checkFlow]);

  // --- 2. データ取得 ---
  const fetchProjects = async (uid: string) => {
    const { data: mData } = await supabase
      .from('project_members')
      .select('project_id')
      .eq('user_id', uid);
    const pIds = mData?.map((m) => m.project_id) || [];
    if (pIds.length > 0) {
      const { data } = await supabase
        .from('projects')
        .select('*')
        .in('id', pIds)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true });
      setProjects(data || []);
    }
  };

  const loadProject = async (p: any) => {
    setIsMyTasksMode(false);
    setSelectedProject(p);
    setCurrentSub(null);
    setIsSidebarOpen(false); // スマホ時はクリック後に閉じる
    const { data: sf } = await supabase
      .from('sub_folders')
      .select('*')
      .eq('project_id', p.id);
    setSubFolders(sf || []);
    const { data: m } = await supabase
      .from('project_members')
      .select('user_id, role, profiles(nickname)')
      .eq('project_id', p.id);
    setProjectMembers(m || []);
    setProjectRole(m?.find((x: any) => x.user_id === user.id)?.role || '一般');
  };

  const fetchTodos = async (sfId: string) => {
    const { data } = await supabase
      .from('todos')
      .select('*')
      .eq('sub_folder_id', sfId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true });
    setTodos(data || []);
  };

  const fetchMyAllTasks = async () => {
    setIsMyTasksMode(true);
    setSelectedProject(null);
    setIsSidebarOpen(false);
    const { data } = await supabase
      .from('todos')
      .select('*, projects(name), sub_folders(name)')
      .eq('assigned_to', user.id)
      .is('deleted_at', null)
      .order('due_date', { ascending: true });
    setMyAllTasks(data || []);
  };

  // --- 3. タスク描画 ---
  const renderTask = (
    t: any,
    index: number,
    isChild = false,
    showContext = false
  ) => (
    <div
      key={t.id}
      className={`bg-white rounded-[1.5rem] border border-slate-100 shadow-sm p-4 md:p-6 mb-3 flex flex-col ${
        isChild ? 'ml-6 md:ml-12 bg-slate-50' : ''
      }`}
    >
      <div className="flex items-start md:items-center justify-between text-left gap-2">
        <div className="flex items-start gap-3 flex-1">
          <input
            type="checkbox"
            checked={t.completed}
            onChange={async () => {
              await supabase
                .from('todos')
                .update({ completed: !t.completed })
                .eq('id', t.id);
              if (isMyTasksMode) fetchMyAllTasks();
              else fetchTodos(currentSub.id);
            }}
            className="w-5 h-5 md:w-6 md:h-6 accent-blue-600 rounded mt-1 md:mt-0 cursor-pointer"
          />
          <div className="flex-1">
            {showContext && (
              <p className="text-[8px] font-black text-blue-500 mb-1 uppercase">
                {t.projects?.name} / {t.sub_folders?.name}
              </p>
            )}
            <p
              className={`text-base md:text-xl font-black ${
                t.completed ? 'line-through text-slate-300' : 'text-slate-800'
              }`}
            >
              {t.text}
            </p>
            {t.due_date && (
              <span className="text-[9px] font-black text-red-500 uppercase mt-1 block">
                ⏰ {t.due_date.replace('T', ' ')}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {t.link_url && (
            <a
              href={t.link_url}
              target="_blank"
              className="bg-blue-600 text-white text-[8px] font-black px-3 py-1.5 rounded-lg shadow-md"
            >
              LINK
            </a>
          )}
          {!isMyTasksMode && !isChild && (
            <button
              onClick={() => {
                const n = prompt('細分化内容');
                if (n)
                  supabase
                    .from('todos')
                    .insert([
                      {
                        text: n,
                        project_id: selectedProject.id,
                        sub_folder_id: currentSub.id,
                        parent_id: t.id,
                        assigned_to: user.id,
                        sort_order: 999,
                      },
                    ])
                    .then(() => fetchTodos(currentSub.id));
              }}
              className="text-[8px] bg-indigo-50 text-indigo-600 font-black px-3 py-1.5 rounded-lg uppercase"
            >
              細分化
            </button>
          )}
          <button
            onClick={async () => {
              if (confirm('消去？')) {
                await supabase.from('todos').delete().eq('id', t.id);
                if (isMyTasksMode) fetchMyAllTasks();
                else fetchTodos(currentSub.id);
              }
            }}
            className="text-slate-300 hover:text-red-500 text-xl font-bold"
          >
            ×
          </button>
        </div>
      </div>
      {!isMyTasksMode &&
        !isChild &&
        todos
          .filter((c) => c.parent_id === t.id)
          .map((c, j) => renderTask(c, j, true))}
    </div>
  );

  // --- UI レンダリング ---

  // ロード中
  if (appState === 'loading')
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center text-white font-black italic animate-pulse text-2xl">
        TEAM SYNC...
      </div>
    );

  // 認証画面 (会員登録・ログイン)
  if (appState === 'auth')
    return (
      <div className="min-h-screen bg-[#0F172A] flex items-center justify-center p-6 text-slate-900">
        <div className="max-w-sm w-full bg-white p-10 md:p-12 rounded-[2.5rem] shadow-2xl">
          <h1 className="text-3xl font-black italic uppercase mb-8 text-center">
            Team Sync
          </h1>
          <div className="space-y-4">
            <input
              placeholder="Email"
              className="w-full bg-slate-50 p-4 rounded-2xl outline-none border border-slate-100"
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              type="password"
              placeholder="Password"
              className="w-full bg-slate-50 p-4 rounded-2xl outline-none border border-slate-100"
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3 pt-4">
              <button
                onClick={() =>
                  supabase.auth
                    .signInWithPassword({ email, password })
                    .then(({ error }) =>
                      error ? alert('ログイン失敗') : window.location.reload()
                    )
                }
                className="bg-slate-100 p-4 rounded-2xl font-black text-sm"
              >
                LOGIN
              </button>
              <button
                onClick={() =>
                  supabase.auth
                    .signUp({ email, password })
                    .then(({ error }) =>
                      error
                        ? alert('登録失敗')
                        : alert('メールを確認してください')
                    )
                }
                className="bg-blue-600 text-white p-4 rounded-2xl font-black text-sm"
              >
                SIGN UP
              </button>
            </div>
          </div>
        </div>
      </div>
    );

  // ニックネーム設定 (初回のみ)
  if (appState === 'nickname-setup')
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-900">
        <div className="max-w-md w-full bg-white p-12 rounded-[3rem] shadow-2xl text-center">
          <h2 className="text-3xl font-black uppercase mb-10 italic">
            Initial Setup
          </h2>
          <input
            value={nicknameInput}
            onChange={(e) => setNicknameInput(e.target.value)}
            placeholder="nishimura"
            className="w-full text-center text-3xl font-black border-b-4 mb-12 outline-none py-2"
          />
          <button
            onClick={async () => {
              if (!nicknameInput) return;
              await supabase
                .from('profiles')
                .upsert({
                  id: user.id,
                  nickname: nicknameInput,
                  email: user.email,
                });
              window.location.reload();
            }}
            className="w-full bg-slate-900 text-white p-6 rounded-[2rem] font-black uppercase shadow-xl"
          >
            Start Experience
          </button>
        </div>
      </div>
    );

  // メイン画面
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-slate-900 font-sans">
      {/* スマホ用ハンバーガーボタン */}
      <button
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        className="lg:hidden fixed top-6 left-6 z-50 bg-[#0F172A] text-white p-3 rounded-2xl shadow-xl"
      >
        {isSidebarOpen ? '✕' : '≡'}
      </button>

      {/* サイドバー */}
      <aside
        className={`
        fixed lg:static inset-y-0 left-0 z-40 w-72 bg-[#0F172A] text-white p-8 flex flex-col shrink-0 shadow-2xl transition-transform duration-300
        ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }
      `}
      >
        <h1 className="text-2xl font-black italic text-blue-400 mb-10 uppercase tracking-tighter mt-12 lg:mt-0">
          Team Sync
        </h1>

        <div className="mb-8 p-5 rounded-3xl bg-slate-800/40 border border-slate-700/50">
          <div className="flex justify-between items-center">
            {isEditingProfile ? (
              <input
                value={nicknameInput}
                onBlur={async () => {
                  await supabase
                    .from('profiles')
                    .update({ nickname: nicknameInput })
                    .eq('id', user.id);
                  setIsEditingProfile(false);
                  setProfile({ ...profile, nickname: nicknameInput });
                }}
                onChange={(e) => setNicknameInput(e.target.value)}
                className="w-full bg-transparent border-b border-blue-400 outline-none text-sm font-bold"
                autoFocus
              />
            ) : (
              <p className="font-bold text-sm truncate pr-2">
                {profile?.nickname}
              </p>
            )}
            <button
              onClick={() => setIsEditingProfile(!isEditingProfile)}
              className="text-[10px] text-blue-400 font-black uppercase tracking-widest"
            >
              {isEditingProfile ? 'Done' : 'Edit'}
            </button>
          </div>
        </div>

        <button
          onClick={fetchMyAllTasks}
          className={`w-full mb-8 p-5 rounded-3xl text-sm font-black transition-all flex items-center gap-3 ${
            isMyTasksMode
              ? 'bg-indigo-600 shadow-xl scale-105'
              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
          }`}
        >
          👤 MY TASKS
        </button>

        <nav className="flex-1 space-y-4 overflow-y-auto pr-2 scrollbar-hide text-left">
          <p className="text-[10px] text-slate-500 font-black px-2 mb-2 uppercase tracking-widest">
            Workspace
          </p>
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => loadProject(p)}
              className={`w-full text-left p-5 rounded-3xl text-sm font-bold transition truncate ${
                selectedProject?.id === p.id && !isMyTasksMode
                  ? 'bg-blue-600 shadow-xl scale-105'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              📁 {p.name}
            </button>
          ))}
          <div className="pt-6 space-y-3">
            <button
              onClick={async () => {
                const n = prompt('新規PJ名');
                if (n) {
                  const { data: newP } = await supabase
                    .from('projects')
                    .insert([{ name: n, sort_order: projects.length }])
                    .select()
                    .single();
                  if (newP) {
                    await supabase
                      .from('project_members')
                      .upsert([
                        {
                          project_id: newP.id,
                          user_id: user.id,
                          role: '管理者',
                        },
                      ]);
                    fetchProjects(user.id);
                    loadProject(newP);
                  }
                }
              }}
              className="w-full border-2 border-dashed border-slate-700 p-5 rounded-3xl text-[10px] font-black text-slate-500 hover:border-slate-400 transition-all"
            >
              + NEW PROJECT
            </button>
            <button
              onClick={async () => {
                const c = prompt('参加コードを入力');
                if (c) {
                  await supabase
                    .from('project_members')
                    .upsert([
                      {
                        project_id: parseInt(c),
                        user_id: user.id,
                        role: '一般',
                      },
                    ]);
                  fetchProjects(user.id);
                }
              }}
              className="w-full text-left p-2 text-[10px] font-black text-blue-400 underline uppercase tracking-tighter"
            >
              ＋ 参加コード入力
            </button>
          </div>
        </nav>

        <button
          onClick={() =>
            supabase.auth.signOut().then(() => window.location.reload())
          }
          className="mt-8 text-[10px] text-slate-500 hover:text-red-400 font-bold uppercase tracking-widest text-left"
        >
          Logout
        </button>
      </aside>

      {/* メインコンテンツ */}
      <main className="flex-1 p-6 md:p-12 lg:p-20 overflow-y-auto">
        <div className="max-w-5xl mx-auto pt-16 lg:pt-0">
          {isMyTasksMode ? (
            <div className="animate-in slide-in-from-bottom-4 duration-500">
              <header className="mb-12 text-left">
                <p className="text-indigo-500 font-black text-xs uppercase tracking-widest mb-3">
                  Individual
                </p>
                <h2 className="text-4xl md:text-6xl font-black italic uppercase text-slate-900 leading-none">
                  My Tasks
                </h2>
              </header>
              {myAllTasks.map((t, i) => renderTask(t, i, false, true))}
            </div>
          ) : selectedProject ? (
            <div>
              <header className="flex flex-col md:flex-row justify-between items-start md:items-end mb-12 gap-6 text-left">
                <div>
                  <h2 className="text-4xl md:text-6xl font-black italic uppercase text-slate-900 tracking-tight leading-none truncate">
                    {selectedProject.name}
                  </h2>
                  <p
                    className="text-[10px] font-black text-slate-400 mt-4 underline cursor-pointer"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        selectedProject.id.toString()
                      );
                      alert('IDコピー成功');
                    }}
                  >
                    招待コード: {selectedProject.id}
                  </p>
                </div>
                {projectRole === '管理者' && (
                  <button
                    onClick={async () => {
                      if (confirm('PJを削除？')) {
                        await supabase
                          .from('projects')
                          .update({ deleted_at: new Date().toISOString() })
                          .eq('id', selectedProject.id);
                        fetchProjects(user.id);
                        setSelectedProject(null);
                      }
                    }}
                    className="bg-red-50 text-red-500 border-2 border-red-100 px-6 py-3 rounded-full font-black text-[10px] shadow-sm"
                  >
                    DELETE PROJECT
                  </button>
                )}
              </header>

              <div className="flex flex-wrap gap-3 mb-12 border-b-2 border-slate-100 pb-8 overflow-x-auto text-left">
                {subFolders.map((sf) => (
                  <div key={sf.id} className="relative group shrink-0">
                    <button
                      onClick={() => {
                        setCurrentSub(sf);
                        fetchTodos(sf.id);
                      }}
                      className={`px-6 md:px-10 py-3 md:py-4 rounded-2xl text-xs md:text-sm font-black transition-all ${
                        currentSub?.id === sf.id
                          ? 'bg-blue-600 text-white shadow-2xl scale-105'
                          : 'bg-white text-slate-400 border border-slate-100 shadow-sm'
                      }`}
                    >
                      {sf.name}
                    </button>
                    {projectRole === '管理者' && (
                      <button
                        onClick={async () => {
                          if (confirm(`案件「${sf.name}」を消去？`)) {
                            await supabase
                              .from('sub_folders')
                              .delete()
                              .eq('id', sf.id);
                            loadProject(selectedProject);
                          }
                        }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-5 h-5 text-[8px] font-black shadow-lg"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                <button
                  onClick={async () => {
                    const n = prompt('新しい案件名');
                    if (n) {
                      await supabase
                        .from('sub_folders')
                        .insert([{ project_id: selectedProject.id, name: n }]);
                      loadProject(selectedProject);
                    }
                  }}
                  className="px-6 py-3 bg-white text-slate-300 border-2 border-dashed border-slate-200 rounded-2xl"
                >
                  +
                </button>
              </div>

              {currentSub && (
                <div className="animate-in fade-in duration-500 text-left">
                  <div className="bg-white p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] shadow-xl border border-slate-50 mb-12">
                    <input
                      value={newTask}
                      onChange={(e) => setNewTask(e.target.value)}
                      placeholder="New Task..."
                      className="w-full text-2xl md:text-3xl font-black border-none bg-slate-50 p-6 md:p-8 rounded-2xl md:rounded-[2.5rem] mb-6 md:mb-8 outline-none text-slate-800"
                    />
                    <div className="flex flex-col md:flex-row gap-4">
                      <input
                        type="datetime-local"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="bg-slate-50 p-4 rounded-xl text-[10px] font-black outline-none border border-slate-100"
                      />
                      <input
                        value={newLinkUrl}
                        onChange={(e) => setNewLinkUrl(e.target.value)}
                        placeholder="URL Link"
                        className="bg-slate-50 p-4 rounded-xl text-[10px] font-black flex-1 outline-none border border-slate-100"
                      />
                      <button
                        onClick={async () => {
                          if (!newTask) return;
                          await supabase
                            .from('todos')
                            .insert([
                              {
                                text: newTask,
                                project_id: selectedProject.id,
                                sub_folder_id: currentSub.id,
                                assigned_to: user.id,
                                due_date: newDueDate || null,
                                link_url: newLinkUrl || null,
                                sort_order: todos.length,
                              },
                            ]);
                          setNewTask('');
                          setNewDueDate('');
                          setNewLinkUrl('');
                          fetchTodos(currentSub.id);
                        }}
                        className="bg-[#0F172A] text-white px-10 py-4 rounded-2xl font-black uppercase text-[10px] hover:bg-blue-600 shadow-xl transition-all"
                      >
                        Add Task
                      </button>
                    </div>
                  </div>
                  {todos
                    .filter((t) => !t.parent_id)
                    .map((t, i) => renderTask(t, i))}
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center opacity-5 select-none">
              <h2 className="text-6xl md:text-[12rem] font-black italic uppercase tracking-tighter text-slate-400">
                Sync
              </h2>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
