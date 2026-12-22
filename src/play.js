// What RUNO Volleyball shows: points and sets, who serves, and the call buttons with their odds
import { SERVES, ATTACKS, DEFENDS } from './engine.js';
import { TEAM } from './board.js';
const bn = n => String(n).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]), TN = ['লাল দল', 'নীল দল'];
export default {
  tapRolls: false,
  badge: (G, p) => bn(G.score[p % 2]),
  made: (G, p) => G.serve === p % 2 && !G.over,
  color: (G, p) => TEAM[p % 2],
  status(G, p, me, on) { if (G.over) return TN[p % 2]; if (!on) return G.serve === p % 2 && G.phase === 'serve' ? 'সার্ভ' : TN[p % 2]; return G.phase === 'serve' ? 'সার্ভ করছে' : G.phase === 'attack' ? 'আক্রমণ বাছছে' : 'আটকানোর চেষ্টা'; },
  score(G, name, me) {
    const t = me % 2; let h = `<b>${TN[0]} ${bn(G.score[0])} - ${bn(G.score[1])} ${TN[1]}</b> · সেট ${bn(G.sets[0])}-${bn(G.sets[1])}` + (G.need > 1 ? ` (জিততে ${bn(G.need)} সেট)` : '') + `<br>তুমি: ${TN[t]}`;
    if (!G.over && G.turn === me) h += G.phase === 'serve' ? ' · তোমার সার্ভ' : G.phase === 'attack' ? ' · গোপনে আক্রমণ বাছো' : ' · প্রতিপক্ষ কী মারবে আন্দাজ করো';
    return h;
  },
  buttons(G, me) {
    if (G.over || G.turn !== me) return [];
    if (G.phase === 'serve') return Object.entries(SERVES).map(([k, s], i) => ({ html: `${s.name}<small>ভুল ${s.fault === 1 ? '১' : '১-২'} · এস ${s.ace === 6 ? '৬' : '৫-৬'}</small>`, a: { t: 'serve', k }, cls: i ? 'red' : '' }));
    if (G.phase === 'attack') return Object.entries(ATTACKS).map(([k, x], i) => ({ html: `${x.name}<small>পয়েন্ট ${bn(x.win)}+</small>`, a: { t: 'attack', k }, cls: ['red', 'blue', 'alt'][i] }));
    return Object.entries(DEFENDS).map(([k, x], i) => ({ html: `${x.name}<small>ঠেকায় ${Object.values(ATTACKS).find(a => a.beat === k).name}</small>`, a: { t: 'defend', k }, cls: ['blue', 'green', 'alt'][i] }));
  },
  botWait: () => 700,
  why: () => 'এখন তোমার পালা নয়',
  async show(ctx, p, a, res) {
    const { sfx } = ctx; if (!res) return;
    if (res.t === 'serve') { if (res.fault) { sfx.no(); ctx.say(p, 'সার্ভ নেটে!', 'cry'); } else if (res.ace) { sfx.special(); ctx.burst('এস!', '#ffe14a'); ctx.act(p, 'joy', 1); } else sfx.hit(1); }
    else if (res.t === 'attack') { sfx.whoosh(); ctx.say(p, 'বল উঠেছে…', ''); }
    else if (res.t === 'defend') {
      const A = ATTACKS[res.att].name;
      if (res.error) { sfx.no(); ctx.say(res.by, `${A} বাইরে!`, 'cry'); }
      else if (res.kill) { sfx.boom(); ctx.burst(res.read ? 'তবুও পয়েন্ট!' : A + '!', '#ffe14a'); ctx.act(res.by, 'joy', 1); }
      else { sfx.hit(2); ctx.say(p, res.read ? `${DEFENDS[res.k].name}! পড়ে ফেলেছি` : `কোনোমতে ${DEFENDS[res.k].name}`, res.read ? 'joy' : ''); }
    }
    if (res.set != null && !res.end) { await ctx.sleep(600); sfx.uno(); ctx.burst(`সেট ${TN[res.set]}`, TEAM[res.set]); }
    await ctx.sleep(150);
  },
  end(G) { const rows = [...Array(G.n).keys()].sort((a, b) => G.sets[b % 2] - G.sets[a % 2]).map(p => [p, `${bn(G.sets[p % 2])} সেট`, `${TN[p % 2]} · এস ${bn(G.aces[p % 2])} · কিল ${bn(G.kills[p % 2])}`]); return { rows, goal: `সেট ${bn(G.sets[0])}-${bn(G.sets[1])}` }; },
};
