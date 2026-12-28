/* Login e dados no Supabase. O app.js só conhece window.Conta. */
window.Conta = (() => {
  const cfg = window.CAIXA_CONFIG || {}, ligado = !!(cfg.url && cfg.key && window.supabase);
  const expirou = /error_code=otp_expired|error=access_denied/.test(location.hash);
  const recuperando = /type=recovery/.test(location.hash);
  const sb = ligado ? window.supabase.createClient(cfg.url, cfg.key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}}) : null;
  const aqui = () => location.origin + location.pathname;

  const MSG = {
    invalid_credentials: 'E-mail ou senha incorretos.',
    email_not_confirmed: 'Falta confirmar o e-mail. Abra a mensagem que enviamos e toque no link.',
    user_already_exists: 'Este e-mail já tem conta. Toque em Já tenho conta.',
    email_exists: 'Este e-mail já tem conta. Toque em Já tenho conta.',
    weak_password: 'Senha fraca. Use pelo menos 8 caracteres e misture letras e números.',
    same_password: 'A senha nova precisa ser diferente da atual.',
    email_address_invalid: 'Este e-mail não é válido.',
    validation_failed: 'Confira o e-mail digitado.',
    signup_disabled: 'O cadastro está fechado. Peça o acesso a quem administra o app.',
    email_address_not_authorized: 'O app ainda não consegue enviar mensagens para este e-mail. Fale com quem administra.',
    over_email_send_rate_limit: 'O limite de e-mails do app foi atingido. Tente daqui a uma hora.',
    over_request_rate_limit: 'Muitas tentativas seguidas. Espere alguns minutos.',
    session_expired: 'Seu acesso expirou. Entre de novo.', session_not_found: 'Seu acesso expirou. Entre de novo.'
  };
  const erro = e => MSG[e?.code] || (e?.name === 'AuthRetryableFetchError' || /fetch|network/i.test(e?.message || '') ? 'Sem conexão com o servidor. Confira a internet e tente de novo.' : 'Não deu certo agora. Tente de novo em instantes.');
  const ok = r => { if (r.error) throw r.error; return r.data; };

  /* ---------- dados: mesma forma de uso do app original (doc, collection, onSnapshot) ---------- */
  function abrirDados() {
    const shops = new Map(), days = new Map(), vS = new Map(), vD = new Map(), pend = {}, ouvS = new Set(), ouvD = new Set();
    let vivo = true, ultima = 0;
    const foto = m => ({docs: [...m].map(([id, d]) => ({id, data: () => d})), size: m.size, metadata: {fromCache: false}});
    const avisaS = () => ouvS.forEach(f => f.next(foto(shops)));
    const avisaD = id => ouvD.forEach(f => f.id === id && f.next(foto(new Map([...(days.get(id) || [])].filter(([d]) => d >= f.de)))));
    const junta = (o, p) => { const r = {...o}; for (const k in p) r[k] = p[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) ? junta(r[k] && typeof r[k] === 'object' ? r[k] : {}, p[k]) : p[k]; return r; };
    const nova = (m, k, em) => { const t = Date.parse(em) || 0; if (t < (m.get(k) || 0)) return false; m.set(k, t); return true; };

    async function lerS() {
      const l = ok(await sb.from('barbearias').select('id,dados,atualizado_em')); if (!vivo) return;
      const ids = new Set(l.map(x => x.id)); for (const id of shops.keys()) if (!ids.has(id) && !pend['shops/' + id]) shops.delete(id);
      for (const x of l) if (!pend['shops/' + x.id] && nova(vS, x.id, x.atualizado_em)) shops.set(x.id, x.dados);
      avisaS();
    }
    async function lerD(id, de) {
      for (let i = 0; ; i += 500) {
        const l = ok(await sb.from('dias').select('data,dados,atualizado_em').eq('barbearia_id', id).gte('data', de).order('data').range(i, i + 499)); if (!vivo) return;
        const m = days.get(id) || days.set(id, new Map()).get(id);
        for (const x of l) if (!pend[`shops/${id}/days/${x.data}`] && nova(vD, id + x.data, x.atualizado_em)) m.set(x.data, x.dados);
        if (l.length < 500) break;
      }
      avisaD(id);
    }
    async function gravar(path, patch) {
      const [, id, , d] = path.split('/'), m = d ? days.get(id) || days.set(id, new Map()).get(id) : shops, k = d || id, antes = m.get(k), avisa = () => d ? avisaD(id) : avisaS();
      pend[path] = (pend[path] || 0) + 1; m.set(k, junta(antes || {}, patch)); avisa();
      try {
        const r = ok(d ? await sb.rpc('salvar_dia', {p_barbearia: id, p_data: d, p_dados: patch}) : await sb.rpc('salvar_barbearia', {p_id: id, p_dados: patch}));
        nova(d ? vD : vS, d ? id + d : id, r.em); m.set(k, r.dados);
      } catch (e) {
        antes ? m.set(k, antes) : m.delete(k); throw {code: e?.code === '42501' ? 'negado' : 'falhou', message: e?.message};
      } finally { if (!--pend[path]) delete pend[path]; if (vivo) avisa(); }
    }
    const reler = () => { if (!vivo || Date.now() - ultima < 15000) return; ultima = Date.now(); lerS().catch(() => {}); new Map([...ouvD].map(f => [f.id, f.de])).forEach((de, id) => lerD(id, de).catch(() => {})); };
    const volta = () => document.visibilityState === 'visible' && reler();
    document.addEventListener('visibilitychange', volta); addEventListener('online', reler);
    const canal = sb.channel('caixa')
      .on('postgres_changes', {event: '*', schema: 'public', table: 'barbearias'}, p => { const x = p.new; if (vivo && x?.id && x.dados && !pend['shops/' + x.id] && nova(vS, x.id, x.atualizado_em)) { shops.set(x.id, x.dados); avisaS(); } })
      .on('postgres_changes', {event: '*', schema: 'public', table: 'dias'}, p => { const x = p.new, id = x?.barbearia_id; if (vivo && id && x.dados && days.has(id) && !pend[`shops/${id}/days/${x.data}`] && nova(vD, id + x.data, x.atualizado_em)) { days.get(id).set(x.data, x.dados); avisaD(id); } })
      .subscribe();
    return {
      doc: path => ({update: p => gravar(path, p)}),
      collection(path) {
        const id = path.split('/')[1]; let de = '';
        const q = {
          where: (campo, op, v) => { de = v; return q; },
          onSnapshot(next, falha) {
            const f = {next, id, de}, set = id ? ouvD : ouvS; set.add(f); ultima = Date.now();
            (id ? lerD(id, de) : lerS()).catch(e => { set.delete(f); falha?.(e); });
            return () => set.delete(f);
          }
        };
        return q;
      },
      fechar() { vivo = false; ouvS.clear(); ouvD.clear(); document.removeEventListener('visibilitychange', volta); removeEventListener('online', reler); sb.removeChannel(canal); }
    };
  }

  /* ---------- sessão ---------- */
  function iniciar({entrou, saiu, novaSenha}) {
    if (!sb) { saiu('sem-config'); return; }
    let atual, dados = null, recupera = recuperando;
    const mudar = s => {
      const id = s?.user?.id || null; if (id === atual) return; atual = id;
      dados?.fechar(); dados = null;
      if (!id) return saiu(expirou ? 'expirou' : '');
      dados = abrirDados(); entrou(dados, s.user); if (recupera) { recupera = false; novaSenha(); }
    };
    // Fora do retorno do Supabase, para não travar a troca de sessão.
    sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { mudar(s); if (ev === 'PASSWORD_RECOVERY') novaSenha(); }, 0));
  }
  return {
    ligado, erro, iniciar,
    entrar: async (email, password) => ok(await sb.auth.signInWithPassword({email, password})),
    async criar(email, password, barbearia) {
      const d = ok(await sb.auth.signUp({email, password, options: {emailRedirectTo: aqui(), data: {barbearia}}}));
      if (!d.session && d.user && !d.user.identities?.length) throw {code: 'user_already_exists'};
      return !!d.session;
    },
    esqueci: async email => ok(await sb.auth.resetPasswordForEmail(email, {redirectTo: aqui()})),
    trocarSenha: async password => ok(await sb.auth.updateUser({password})),
    sair: () => sb.auth.signOut({scope: 'local'})
  };
})();
