import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as api from './api.js';
import Login from './Login.jsx';
import Payments from './Payments.jsx';
import CaseView from './CaseView.jsx';

const SESSION_KEY = 'review-token';

export default function App() {
  const [user, setUser] = useState(null);            // { user_id, roles }
  const [caseId, setCaseId] = useState(null);
  // kept here so that coming back from a case shows the same tab, page and search
  const [view, setView] = useState({ category: '', page: 0, search: '' });
  const changeView = useCallback((patch) => setView((v) => ({ ...v, ...patch })), []);
  const [tick, setTick] = useState(0);               // bumped by the live stream: screens reload when it changes
  const [lastEvent, setLastEvent] = useState(null);
  const [live, setLive] = useState(false);
  const closeStream = useRef(null);

  const signIn = useCallback(async (token) => {
    api.setToken(token);
    const who = await api.me();
    try { sessionStorage.setItem(SESSION_KEY, token); } catch { /* private mode: fine */ }
    setUser(who);
  }, []);

  const signOut = useCallback(() => {
    api.setToken(null);
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    setUser(null);
    setCaseId(null);
  }, []);

  // keep the session over a page refresh
  useEffect(() => {
    let saved = null;
    try { saved = sessionStorage.getItem(SESSION_KEY); } catch { /* ignore */ }
    if (saved) signIn(saved).catch(signOut);
  }, [signIn, signOut]);

  // one live stream per signed-in user
  useEffect(() => {
    if (!user) return undefined;
    closeStream.current = api.openStream((name, data) => {
      setLastEvent({ name, ...data, at: new Date() });
      setTick((t) => t + 1);
    });
    setLive(true);
    return () => { closeStream.current?.(); setLive(false); };
  }, [user]);

  if (!user) return <Login onToken={signIn} />;

  const canDecide = user.roles.includes('L3_OFFICER');
  return (
    <div className="app">
      <header className="top">
        <h1 onClick={() => setCaseId(null)}>Sanctions Review Desk</h1>
        <span className={`live ${live ? 'on' : ''}`} title={lastEvent ? `${lastEvent.name} at ${lastEvent.at.toLocaleTimeString()}` : 'waiting for events'}>
          {live ? 'live' : 'offline'}
        </span>
        <span className="spacer" />
        <span className="who">{user.user_id} <small>{user.roles.join(', ')}</small></span>
        <button className="ghost" onClick={signOut}>Sign out</button>
      </header>
      <main>
        {caseId
          ? <CaseView caseId={caseId} user={user} canDecide={canDecide} tick={tick} onBack={() => setCaseId(null)} />
          : <Payments view={view} onView={changeView} tick={tick} onOpen={setCaseId} />}
      </main>
    </div>
  );
}
