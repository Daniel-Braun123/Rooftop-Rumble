import { decode } from './game/wire'
import './styles.css'
import {
  createElement,
  Plus,
  LogIn,
  ArrowRight,
  Bot,
  Volume2,
  VolumeX,
  Settings,
  LogOut,
  Keyboard,
  MapPin,
  X,
  Copy,
  Check,
  RotateCcw,
} from 'lucide'
import { collapseWarning, collapseTimes, isGrounded, mode, duration, pulseAt } from './game/rounds'
import { mapIds, newMaps } from './game/maps'
import {
  colors,
  names,
  gripSteps,
  dashCooldown,
  slamCooldown,
  target,
  canEscape,
  empty,
  type State,
} from './game/arena.ts'
import { createScene } from './game/scene'
import { soundtrack, warningSound, audioSettings, actionSound, noise, audioTransition } from './game/audio'

const $ = (id: string) => document.getElementById(id)!
const icons: Record<string, typeof Plus> = {
  plus: Plus,
  door: LogIn,
  arrow: ArrowRight,
  bot: Bot,
  sound: Volume2,
  mute: VolumeX,
  settings: Settings,
  exit: LogOut,
  keyboard: Keyboard,
  pin: MapPin,
  close: X,
  copy: Copy,
  check: Check,
  again: RotateCcw,
}
function icon(name: string) {
  return createElement(icons[name]).outerHTML
}
document.querySelectorAll<HTMLElement>('[data-i]').forEach((i) => (i.outerHTML = icon(i.dataset.i!)))
const modal = $('modal') as HTMLDialogElement
const pref = localStorage
let quality = pref.quality || 'high'
let quiet = pref.quiet === '1',
  reduce = pref.reduce ? pref.reduce === '1' : matchMedia('(prefers-reduced-motion:reduce)').matches
function soundIcon() {
  const text = quiet ? 'Ton einschalten' : 'Ton ausschalten'
  $('sound').innerHTML = icon(quiet ? 'mute' : 'sound')
  $('sound').title = text
  $('sound').setAttribute('aria-label', text)
}
soundIcon()
$('sound').onclick = () => {
  quiet = !quiet
  audioSettings(quiet)
  pref.quiet = quiet ? '1' : '0'
  soundIcon()
}
let toastTimer = 0
function toast(t: string) {
  $('toast').textContent = t
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => ($('toast').textContent = ''), 3500)
}
const keys = new Set<string>()
let listening = ''
function open(title: string, body: string) {
  keys.clear()
  input()
  $('content').innerHTML = '<h2>' + title + '</h2>' + body
  $('error').textContent = ''
  if (!modal.open) modal.showModal()
}
modal.querySelector('button')!.onclick = () => modal.close()
modal.onclose = () => {
  listening = ''
  if (!state) {
    skin = Number(pref.skin || 0)
    $('outfit').textContent = names[skin] + ' · Outfit'
  }
}
modal.onclick = (e) => {
  if (e.target === modal) {
    const r = modal.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close()
  }
}
const defaults: Record<string, string> = {
  up: 'KeyW',
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  jump: 'Space',
  grab: 'KeyE',
  push: 'KeyF',
  dodge: 'ShiftLeft',
}
const labels: Record<string, string> = {
  up: 'Vor',
  left: 'Links',
  down: 'Zurück',
  right: 'Rechts',
  jump: 'Springen / Befreien',
  grab: 'Greifen / Festhalten',
  push: 'Schubsen / Werfen / Aufprall',
  dodge: 'Ausweichen / Parade',
}
let bindings: Record<string, string> = { ...defaults, ...JSON.parse(pref.keys || '{}') }
const arrows: Record<string, string> = {
  up: 'ArrowUp',
  left: 'ArrowLeft',
  down: 'ArrowDown',
  right: 'ArrowRight',
}
const arrowSymbols: Record<string, string> = { ArrowUp: '↑', ArrowLeft: '←', ArrowDown: '↓', ArrowRight: '→' }
// Explicit bindings take priority over the extra movement keys.
const availableArrow = (direction: string) =>
  Object.values(bindings).includes(arrows[direction]) ? undefined : arrows[direction]
const key = (k: string) =>
  arrowSymbols[bindings[k]] ??
  bindings[k]
    .replace(/^Key/, '')
    .replace('Space', 'Leertaste')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'R-Shift')
function movementKeys() {
  const directions = Object.keys(arrows)
  const extra = directions
    .map(availableArrow)
    .map((code) => (code ? arrowSymbols[code] : ''))
    .join('')
  return directions.map(key).join(' ') + (extra ? ' / ' + extra : '')
}
function settings() {
  open(
    'Einstellungen',
    '<label class="row">Grafik<select id="quality"><option value="high">Hoch</option><option value="low">Sparsam</option></select></label><label class="row">Lautstärke<input id="volume" type="range" min="0" max="100"></label><label class="row">Trainingshinweise<input id="tips" type="checkbox"></label><div class="row"><span>Bewegung reduzieren</span><input aria-label="Bewegung reduzieren" type="checkbox" id="reduce" ' +
      (reduce ? 'checked' : '') +
      '></div><label>Tasten ändern</label>' +
      Object.keys(bindings)
        .map(
          (a) =>
            '<div class="row"><span>' +
            labels[a] +
            '</span><button class="chip" id="bind-' +
            a +
            '">' +
            key(a) +
            '</button></div>',
        )
        .join('') +
      '<br><button id="reset" class="plain">Zurücksetzen</button>',
  )
  const profile = $('quality') as HTMLSelectElement,
    volume = $('volume') as HTMLInputElement,
    tips = $('tips') as HTMLInputElement
  profile.value = quality
  profile.onchange = () => {
    quality = pref.quality = profile.value
    view?.quality(quality)
  }
  volume.value = pref.volume ?? '70'
  volume.oninput = () => {
    pref.volume = volume.value
    audioSettings(quiet)
    noise(0.07, 800)
  }
  tips.checked = pref.tips !== '0'
  tips.onchange = () => (pref.tips = tips.checked ? '1' : '0')
  $('reduce').onchange = (e) => {
    reduce = (e.target as HTMLInputElement).checked
    pref.reduce = reduce ? '1' : '0'
  }
  for (const a in bindings)
    $('bind-' + a).onclick = () => {
      if (listening) $('bind-' + listening).textContent = key(listening)
      listening = a
      $('bind-' + a).textContent = 'Taste drücken'
    }
  $('reset').onclick = () => {
    bindings = { ...defaults }
    listening = ''
    delete pref.keys
    settings()
  }
}
$('settings').onclick = settings
$('help').onclick = () => {
  const arena = state && state.phase !== 'lobby' ? state.mapId : map.value
  const advice = mapIds
    .filter((id) => !arena || arena === 'random' || id === arena)
    .map((id) =>
      id === 'baustellendach'
        ? 'Baustellendach · Links federt das Sprungtuch, rechts hebt dich der Lüfter an.'
        : id === 'radar'
          ? 'Radarstation · Stell dich vom Zentrum aus hinter einen Schaltschrank. Die Welle endet an der Vorderseite. Im Freien helfen Sprung und Parade.'
          : newMaps[id].title + ' · ' + newMaps[id].hint,
    )
    .join('</p><p>')
  open(
    'Steuerung',
    '<p>Bleib als Letzter auf dem Dach. Wer zuerst drei Runden gewinnt, holt den Sieg.</p>' +
      [
        [movementKeys(), 'Laufen und zielen'],
        [key('jump'), 'Springen oder hochziehen'],
        [key('grab'), 'Halten zum Greifen oder Klettern'],
        [key('push'), 'Schubsen, im Sprung auf den Boden stampfen'],
        [key('grab') + ' + ' + key('push'), 'Werfen ab 0,6 s, Kraftwurf ab 1,04 s'],
        [key('dodge'), 'Im Stand parieren, in Bewegung ausweichen'],
      ]
        .map(([k, t]) => '<div class="row"><kbd>' + k + '</kbd><span>' + t + '</span></div>')
        .join('') +
      '<p>Triff dieselbe Person innerhalb von 1,48 s zweimal, um sie weiter wegzustoßen. Ein geworfener Spieler kann andere mitreißen.</p><p>Gepackt? Drücke beim Hinweis „Befreien“ einmal ' +
      key('jump') +
      '. Halte im Fall ' +
      key('grab') +
      ', um dich an der Kante festzuklammern. Greif einen hängenden Spieler und geh rückwärts, um ihn zu retten.</p><p>Die schraffierten Platten fallen nach zwei Sekunden.</p><p>' +
      advice +
      '</p>',
  )
}
let skin = Number(pref.skin || 0),
  pending = '',
  id = -1,
  lan = '',
  ws: WebSocket,
  state: State | undefined,
  view: ReturnType<typeof createScene> | undefined

const map = $('map') as HTMLSelectElement,
  level = $('level') as HTMLSelectElement
for (const key of mapIds)
  map.add(new Option(key === 'baustellendach' ? 'Baustellendach' : newMaps[key].title, key))
$('repeat').onclick = () => send({ type: 'retry', same: true })
$('retry').onclick = () => send({ type: 'retry' })
const send = (data: object) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(data))
}
function rotateControls() {
  return '<div class="rotate"><button type="button" class="chip" data-spin="-1" aria-label="Nach links drehen">↶</button> Ansicht drehen · ← → <button type="button" class="chip" data-spin="1" aria-label="Nach rechts drehen">↷</button></div>'
}
document.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLElement>('[data-spin]')
  if (button) view?.turn(Number(button.dataset.spin) * 0.6)
})
let drag: number | undefined
window.addEventListener('pointerdown', (e) => {
  if (
    e.clientX > innerWidth * 0.48 &&
    (!state || state.phase === 'lobby') &&
    (e.target === modal || e.target instanceof HTMLCanvasElement)
  )
    drag = e.clientX
})
window.addEventListener('pointermove', (e) => {
  if (drag !== undefined) {
    view?.turn((e.clientX - drag) * 0.011)
    drag = e.clientX
  }
})
for (const event of ['pointerup', 'pointercancel', 'blur'])
  window.addEventListener(event, () => (drag = undefined))
function setup(mode: string, code = '') {
  open(
    mode === 'outfit' ? 'Outfit wählen' : mode === 'new' ? 'Raum erstellen' : 'Raum beitreten',
    '<form id="setup">' +
      (mode === 'join'
        ? '<label for="code">Raumcode</label><input id="code" maxlength="6" required pattern="[a-zA-Z0-9]{6}" placeholder="ABC123" autocomplete="off">'
        : '') +
      '<label for="name">Dein Name</label><input id="name" autocomplete="off" maxlength="14" placeholder="' +
      names[skin] +
      '"><label>Deine Figur</label><div class="avatars">' +
      names
        .map(
          (n, i) =>
            '<button type="button" data-skin="' +
            i +
            '" style="--skin:' +
            colors[i] +
            ';--pic:' +
            [7, 35, 65, 93][i] +
            '%" aria-pressed="' +
            (i === skin) +
            '"><span class="portrait"></span><b>' +
            n +
            '</b></button>',
        )
        .join('') +
      '</div>' +
      rotateControls() +
      '<button class="bar hot">' +
      (mode === 'outfit' ? 'Übernehmen' : mode === 'new' ? 'Lobby öffnen' : 'Beitreten') +
      icon('arrow') +
      '</button></form>',
  )
  const username = $('name') as HTMLInputElement
  username.value = pref.nick || ''
  if (mode === 'join') ($('code') as HTMLInputElement).value = code
  document.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach(
    (b) =>
      (b.onclick = () => {
        skin = Number(b.dataset.skin)
        username.placeholder = names[skin]
        document
          .querySelectorAll('[data-skin]')
          .forEach((i) => i.setAttribute('aria-pressed', String(i === b)))
      }),
  )
  $('setup').onsubmit = (e) => {
    e.preventDefault()
    pref.nick = username.value.trim()
    pref.skin = String(skin)
    $('outfit').textContent = names[skin] + ' · Outfit'
    if (mode === 'outfit') {
      modal.close()
      return
    }
    if (ws.readyState !== 1) {
      $('error').textContent = 'Server nicht verbunden.'
      return
    }
    send({ type: mode, code: ($('code') as HTMLInputElement)?.value.toUpperCase(), name: pref.nick, skin })
  }
  if (mode === 'join') {
    const codeField = $('code') as HTMLInputElement
    codeField.oninput = () => send({ type: 'seats', code: codeField.value.toUpperCase() })
    if (code) send({ type: 'seats', code: code.toUpperCase() })
  }
  if (mode === 'join' && !code) $('code').focus()
  else username.focus()
}
$('outfit').textContent = names[skin] + ' · Outfit'
$('outfit').onclick = () => setup('outfit')
$('create').onclick = () => setup('new')
$('join').onclick = () => setup('join')
$('practice').onclick = () => {
  if (ws.readyState === 1) send({ type: 'train', name: pref.nick, skin, map: map.value, level: level.value })
  else toast('Server nicht verbunden.')
}
$('exit').onclick = () => {
  open(
    'Raum verlassen?',
    '<p>Dein Platz wird sofort frei.</p><button class="bar hot" id="leave">Verlassen</button>',
  )
  $('leave').onclick = () => {
    send({ type: 'leave' })
    home()
  }
}
function home() {
  view?.clearReactions()
  dockTime = 0
  state = undefined
  id = -1
  delete sessionStorage.session
  keys.clear()
  modal.close()
  $('home').hidden = false
  $('hud').hidden = $('lobby').hidden = $('exit').hidden = true
  document.body.classList.remove('playing', 'ended')
  history.replaceState(null, '', location.pathname)
}
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/game')
  ws.onclose = (event) => {
    if (event.code === 4001) {
      home()
      toast('Du spielst jetzt in einem anderen Tab.')
    }
    $('connection').classList.remove('online')
    $('connection').lastElementChild!.textContent = 'Verbinde …'
    if (state) keys.clear()
    view?.clearIntent()
    if (state) toast('Verbindung verloren. Verbinde erneut …')
    else if (event.code !== 4001)
      toast('Server nicht erreichbar. Starte Spielen.cmd. Wir verbinden dich automatisch.')
    setTimeout(connect, 900)
  }
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.seats && modal.open && ($('code') as HTMLInputElement)?.value.toUpperCase() === msg.code) {
      for (const b of document.querySelectorAll<HTMLButtonElement>('[data-skin]')) {
        b.disabled = msg.seats.includes(Number(b.dataset.skin))
        b.title = b.disabled ? 'Belegt' : ''
      }
      if (msg.seats.includes(skin))
        document.querySelector<HTMLButtonElement>('[data-skin]:not(:disabled)')?.click()
    }
    if (msg.hello) {
      if (modal.open && $('code'))
        send({ type: 'seats', code: ($('code') as HTMLInputElement).value.toUpperCase() })
      $('connection').classList.add('online')
      $('connection').lastElementChild!.textContent = 'Server online'
      if (sessionStorage.session) {
        pending = 'back'
        send({ type: 'back', ...JSON.parse(sessionStorage.session) })
      }
      return
    }
    if (msg.error) {
      if (pending === 'back') {
        pending = ''
        home()
      }
      if (modal.open) $('error').textContent = msg.error
      else toast(msg.error)
      return
    }
    if (msg.key) {
      state = undefined
      pending = ''
      id = msg.id
      lan = msg.lan
      sessionStorage.session = JSON.stringify({ key: msg.key, code: msg.code })
      modal.close()
      $('toast').textContent = ''
    }
    if (!frozen && msg.state && id >= 0) update(decode(msg.state))
  }
}
connect()
const invite = new URLSearchParams(location.search).get('room')
if (invite && /^[a-z0-9]{6}$/i.test(invite)) {
  if (sessionStorage.session && JSON.parse(sessionStorage.session).code !== invite)
    delete sessionStorage.session
  if (!sessionStorage.session) setup('join', invite)
}
function lobby(s: State) {
  const me = s.players.find((p) => p.id === id)!,
    host = id === s.host
  const all = s.players.length >= 2 && s.players.every((p) => p.ready && p.online)
  const url = new URL(location.pathname, location.origin)
  if (lan) url.hostname = lan
  url.searchParams.set('room', s.code)
  const shareable = !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  $('lobby').innerHTML =
    '<h2>Lobby</h2>' +
    (s.notice ? '<p>' + s.notice + '</p>' : '') +
    '<div class="row"><div class="roomcode">' +
    s.code +
    '</div><button class="chip" id="copy">' +
    icon('copy') +
    'Link kopieren</button></div>' +
    (shareable
      ? '<label for="room-invite">Einladungslink für deine Freunde</label><input id="room-invite" readonly>'
      : '<p>Verbinde diesen Rechner mit dem WLAN und öffne die Lobby erneut, um Freunde einzuladen.</p>') +
    '<label>Kran 17 &nbsp; / &nbsp; ' +
    s.players.length +
    ' von 4 Spielern</label>' +
    s.players
      .map(
        (p) =>
          '<div class="row seat"><div class="portrait" style="--pic:' +
          [7, 35, 65, 93][p.id] +
          '%;--skin:' +
          colors[p.id] +
          '"></div><span>' +
          p.name +
          (p.name === names[p.id] ? '' : ' · ' + names[p.id]) +
          (p.id === id ? ' (Du)' : '') +
          (p.id === s.host ? ' <b>Leitung</b>' : '') +
          '</span><b class="' +
          (p.ready ? 'yes' : '') +
          '">' +
          (!p.online ? 'Offline' : p.ready ? 'Bereit' : 'Wartet') +
          '</b></div>',
      )
      .join('') +
    '<div class="row seat"><b>Freier Platz</b></div>'.repeat(4 - s.players.length) +
    rotateControls() +
    '<button class="bar hot" id="ready">' +
    (all && host ? 'Partie starten' : me.ready ? 'Bereitschaft zurücknehmen' : 'Bereit') +
    icon(all && host ? 'arrow' : 'check') +
    '</button>'
  $('ready').onclick = () => send({ type: all && host ? 'start' : 'ready' })
  const copy = $('copy') as HTMLButtonElement
  copy.disabled = !shareable
  const field = $('room-invite') as HTMLInputElement | null
  if (!field) return
  field.value = url.href
  field.onclick = () => field.select()
  copy.onclick = async () => {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(field.value)
      else {
        field.focus()
        field.select()
        if (!document.execCommand('copy')) throw new Error('manual-copy')
      }
      toast('Einladungslink kopiert')
    } catch {
      field.focus()
      field.select()
      toast('Link markiert. Mit der Kopierfunktion deines Browsers kopieren.')
    }
  }
}
let dockTime = 0
function update(s: State) {
  const old = state
  state = s
  if (!old || old.code !== s.code || old.round !== s.round || s.time < old.time || s.phase === 'lobby') {
    view?.clearReactions()
    dockTime = 0
  } else {
    const seen = old.events.at(-1)?.seq ?? 0
    for (const e of s.events) {
      if (e.seq <= seen) continue
      view?.reaction(e, reduce)
      actionSound(e.kind)
      if (e.kind === 'splash') dockTime = 0.84
    }
  }
  const paused = s.pause !== undefined
  if (paused || s.phase === 'lobby') {
    keys.clear()
    view?.clearIntent()
  }
  audioTransition(s, old)
  const game = s.phase !== 'lobby'
  $('exit').hidden = false
  $('lobby').hidden = game
  $('home').hidden = true
  $('hud').hidden = !game
  document.body.classList.toggle('playing', game)
  document.body.classList.toggle('ended', s.phase === 'end')
  if (!game) {
    lobby(s)
    return
  }
  if (!view) return
  if (s.phase === 'play' && old?.phase === 'count') document.getElementById('ready')?.blur()
  if (s.phase !== old?.phase) {
    noise(0.32, 520, 0.5)
    if (s.phase !== 'play') {
      keys.clear()
      view.clearIntent()
    } else input()
  }
  for (const p of s.players) {
    const prev = old?.players.find((a) => a.id === p.id)
    if (prev && p.flash > 0 && (p.flash > prev.flash || p.action !== prev.action)) {
      const hit = ['hit', 'power', 'counter', 'slam', 'throw', 'out'].includes(p.action)
      if (hit && p.id === id) view.impact()
      if (
        !['catch', 'save'].includes(p.action) &&
        !(p.action === 'out' && s.mapId === 'frachtkai') &&
        (p.action !== 'hit' || !['throw', 'power'].includes(p.impact))
      )
        actionSound(p.action)
    }
    if (p.id === id && prev && prev.vy < -4 && isGrounded(s.mapId, s.round, p, s.time)) noise(0.09, 760, 0.3)
  }
  const collapses = collapseTimes(s.mapId)
  for (const t of collapses)
    if (old && old.round === s.round && old.mapId === s.mapId && s.time >= t && old.time < t) {
      view.impact()
      noise(0.64, 390, 1)
    }
  const me = s.players.find((p) => p.id === id)!
  $('round').textContent = 'Runde ' + s.round
  $('alive').textContent = s.players.filter((p) => p.alive).length + ' aktiv'
  const seconds = Math.max(0, Math.ceil(duration - s.time))
  const mapId = s.mapId
  const original = mapId === 'baustellendach'
  const variant = original ? mode(s.round) : newMaps[mapId]
  const title = original ? 'Baustellendach · ' + variant.title : variant.title
  $('variant').textContent = title
  document.querySelector('.arena-name')!.innerHTML =
    '<i class="slashes"></i>' + (original ? 'Kran 17' : variant.title)
  $('repeat').hidden = !(s.training && (s.phase === 'play' || s.phase === 'score'))
  $('retry').hidden = !(s.training && !me.alive && s.phase === 'play')
  const combat = $('combat')
  combat.hidden = paused || !me.alive || s.phase !== 'play'
  const ability = (name: string, remaining: number, total: number) =>
    '<div class="ability' +
    (remaining > 0 ? ' spent' : '') +
    '" style="--fill:' +
    100 * (1 - remaining / total) +
    '%">' +
    name +
    '<b>' +
    (remaining > 0 ? remaining.toFixed(1) + ' s' : 'Bereit') +
    '</b></div>'
  const bars = ability('Abwehr', me.dodgeCD, dashCooldown) + ability('Aufprall', me.slamCD, slamCooldown)
  if (combat.dataset.bars !== bars) {
    combat.innerHTML = bars
    combat.dataset.bars = bars
  }
  $('time').textContent = '0' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  const roster = s.result?.players ?? s.players
  const scores = roster
    .map(
      (p) =>
        '<div style="opacity:' +
        (s.result || ('alive' in p && p.alive) ? 1 : 0.5) +
        '"><b style="background:' +
        colors[p.id] +
        '"></b><span>' +
        p.name +
        (p.id === id && (!s.result || me.participant) ? ' · DU' : '') +
        '</span>' +
        '<i class="won"></i>'.repeat(p.score) +
        '<i></i>'.repeat(3 - p.score) +
        '</div>',
    )
    .join('')
  if ($('scores').innerHTML !== scores) $('scores').innerHTML = scores
  const pulse = pulseAt(s.round, s.time, s.mapId)
  const warning =
    pulse && pulse.age < 0
      ? mapId === 'radar'
        ? 'Druckwelle · Deckung oder Sprung!'
        : 'Druckwelle · Springen!'
      : collapseWarning(s.mapId, s.time)
  if (s.phase === 'play' && warning && warning !== $('warning').textContent) warningSound()
  $('warning').textContent = s.phase === 'play' ? warning : ''
  const keysText = (...ks: string[]) => '<kbd>' + ks.map(key).join(' ') + '</kbd>'
  let hint =
    '<kbd>' +
    movementKeys() +
    '</kbd> Laufen ' +
    keysText('jump') +
    ' Springen ' +
    keysText('grab') +
    ' Greifen ' +
    keysText('push') +
    ' Schubsen ' +
    keysText('dodge') +
    ' Abwehr'
  if (
    !isGrounded(s.mapId, s.round, me, s.time) &&
    me.y > 0.32 &&
    me.slamCD <= 0 &&
    me.stun <= 0 &&
    me.cd <= 0
  )
    hint = keysText('push') + ' Aufprall · Gegner im Umkreis wegstoßen'
  else if (me.stun > 0 && me.impact === 'clash') hint = 'Gleichzeitig geschubst!'
  else if (me.stun > 0) hint = keysText('grab') + ' Zum Festhalten gedrückt halten'
  else if (me.parry > 0) hint = 'Parade aktiv'
  else if (me.follow > 0 && me.cd <= 0 && me.y >= 0)
    hint =
      target(s, me, 1.92)?.id === me.comboTarget
        ? keysText('push') + ' Jetzt Kombo treffen!'
        : 'Für die Kombo nachsetzen!'
  if (s.training && pref.tips !== '0' && me.alive && me.stun <= 0 && me.dodgeCD === 0 && target(s, me, 2.4))
    hint = keysText('dodge') + ' Im Stand parieren'
  if (!me.alive) {
    const reason =
      me.action !== 'out'
        ? 'Du schaust zu'
        : me.blame > 0
          ? (
              {
                pulse: 'Druckwelle',
                throw: 'Wurf',
                power: 'Kraftwurf',
                combo: 'Kombo',
                domino: 'Mitgerissen',
                counter: 'Konter',
                push: 'Schubser',
                slam: 'Aufprall',
                clash: 'Zusammenprall',
              } as Record<string, string>
            )[me.impact]
          : 'Halt verloren'
    hint = (reason || 'Ausgeschieden') + ' · Nächste Runde bist du wieder dabei'
  } else if (me.hang > 0) hint = me.held >= 0 ? 'Du wirst hochgezogen!' : keysText('jump') + ' Hochziehen!'
  else if (me.held >= 0)
    hint = me.tried
      ? 'Gepackt!'
      : me.gripStep < gripSteps.start
        ? 'Gleich befreien …'
        : canEscape(me.gripStep)
          ? keysText('jump') + ' Jetzt befreien!'
          : 'Festgehalten'
  else if (me.holding >= 0)
    hint = s.players.some((q) => q.id === me.holding && q.hang > 0)
      ? 'Rückwärts gehen zum Retten'
      : me.gripStep >= gripSteps.power
        ? keysText('push') + ' Kraftwurf!'
        : me.gripStep >= gripSteps.throw
          ? keysText('push') + ' Werfen! ' + keysText('grab') + ' für Kraftwurf halten'
          : 'Halten …'
  if (s.training && pref.tips === '0' && me.alive) hint = ''
  if (s.phase === 'count')
    hint = 'Bleib oben. Halte ' + keysText('grab') + ' zum Greifen. Mit ' + keysText('push') + ' wirfst du.'
  const waiting = 'Warte auf Rückkehr · ' + Math.ceil(s.pause ?? 0) + ' s'
  if (s.phase === 'end') hint = me.participant ? '' : 'Bei der nächsten Partie bist du dabei'
  if (paused) hint = 'Raumleitung · ' + s.players.find((p) => p.id === s.host)?.name
  $('actions').hidden = !hint
  if ($('actions').innerHTML !== hint) $('actions').innerHTML = hint
  const message = $('message')
  if (paused && s.phase !== 'score')
    message.innerHTML =
      '<article><h2>Warte auf Rückkehr</h2><p>Noch ' + Math.ceil(s.pause!) + ' s reserviert</p></article>'
  else if (s.phase === 'count')
    message.innerHTML =
      '<div class="intro"><small>' +
      title +
      '</small>' +
      Math.max(1, Math.ceil(s.wait)) +
      '<span>' +
      variant.hint +
      '</span></div>'
  else if (s.phase === 'play') message.innerHTML = s.time < 0.52 ? '<div class="go">Los!</div>' : ''
  else {
    const win = roster.find((p) => p.id === s.result?.winner)
    message.innerHTML =
      '<article><span>' +
      (s.phase === 'end' ? 'Gesamtsieg' : 'Runde ' + s.round) +
      '</span><h2>' +
      (win ? win.name + ' gewinnt!' : 'Unentschieden') +
      '</h2><p>' +
      s.highlight +
      '</p>' +
      (s.phase === 'end'
        ? id === s.host
          ? '<button id="again" class="plain">' + icon('again') + ' Revanche</button>'
          : 'Warte auf die Raumleitung'
        : paused
          ? waiting
          : 'Nächste Runde in ' + Math.ceil(s.wait) + ' s') +
      '</article>'
    if (s.phase === 'end') {
      message
        .querySelector('article')!
        .insertAdjacentHTML('beforeend', '<button id="backHome" class="plain">Zurück zum Menü</button>')
      $('backHome').onclick = () => {
        send({ type: 'leave' })
        home()
      }
    }
    if ($('again')) $('again').onclick = () => send({ type: 'again' })
  }
}
function input(edge = '') {
  if (state?.phase !== 'play' || state.pause !== undefined) return
  const held = (direction: string) => {
    const arrow = availableArrow(direction)
    return Number(keys.has(bindings[direction]) || (arrow !== undefined && keys.has(arrow)))
  }
  view?.intent(
    held('right') - held('left'),
    held('down') - held('up'),
    edge === bindings.jump ? 'jump' : edge === bindings.push ? 'push' : edge ? 'key' : '',
  )
  send({
    ...empty(),
    type: 'input',
    x: held('right') - held('left'),
    z: held('down') - held('up'),
    grab: keys.has(bindings.grab),
    jump: edge === bindings.jump,
    push: edge === bindings.push,
    dodge:
      edge === bindings.dodge ||
      (bindings.dodge === 'ShiftLeft' &&
        edge === 'ShiftRight' &&
        !Object.values(bindings).includes('ShiftRight')),
  })
}
window.addEventListener('keydown', (e) => {
  if (listening && modal.open && e.code !== 'Escape') {
    e.preventDefault()
    if (!/^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft|ShiftRight|Arrow(Left|Right|Up|Down))$/.test(e.code)) return
    const other = Object.keys(bindings).find((k) => bindings[k] === e.code)
    if (other) bindings[other] = bindings[listening]
    bindings[listening] = e.code
    pref.keys = JSON.stringify(bindings)
    listening = ''
    settings()
    return
  }
  if (
    (e.code === 'ArrowLeft' || e.code === 'ArrowRight') &&
    ((modal.open && $('setup')) || (!modal.open && (!state || state.phase === 'lobby'))) &&
    !(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)
  ) {
    e.preventDefault()
    view?.turn(e.code === 'ArrowLeft' ? -0.3 : 0.3)
    return
  }
  if (modal.open) return
  if (e.code === 'F1') {
    e.preventDefault()
    $('help').click()
    return
  }
  if (e.code === 'Escape' && state) {
    $('exit').click()
    return
  }
  if (
    !state ||
    (!Object.values(bindings).includes(e.code) && !arrowSymbols[e.code] && e.code !== 'ShiftRight') ||
    state.pause !== undefined ||
    !['play', 'count'].includes(state.phase)
  )
    return
  e.preventDefault()
  if (!e.repeat) {
    keys.add(e.code)
    input(e.code)
  }
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  input()
})
window.addEventListener('blur', () => {
  keys.clear()
  input()
})
setInterval(() => input(), 65)
let prev = performance.now(),
  clock = 0
try {
  view = createScene()
  view.quality(quality)
  $('loading').hidden = true
  view.renderer.domElement.addEventListener('webglcontextlost', () => {
    $('loading').hidden = false
    $('loading').innerHTML = 'Grafikverbindung verloren. <button class="plain" id="reload">Neu laden</button>'
    $('reload').onclick = () => location.reload()
  })
} catch (err) {
  console.error(err)
  $('loading').innerHTML =
    'WebGL 2 konnte nicht starten. Hardwarebeschleunigung prüfen. <button class="plain" id="reload">Erneut versuchen</button>'
  $('reload').onclick = () => location.reload()
}
let frameTime = 0
let frozen: State | undefined,
  freezeClock = 0
let monitor: HTMLElement | undefined
if (import.meta.env.DEV) {
  const dev = {
    freeze: (offset: number, at?: number) => {
      if (!frozen) {
        frozen = structuredClone(state)
        freezeClock = clock
      }
      if (frozen && at !== undefined) {
        frozen.time = at
        frozen.phase = 'play'
        update(frozen)
      }
      view?.shift(offset)
      return frozen
    },
    resume: () => {
      view?.shift(0)
      frozen = undefined
    },
  }
  Object.assign(window, { __ROOF_DEV__: dev })
  addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      e.preventDefault()
      if (monitor) {
        monitor.remove()
        monitor = undefined
      } else {
        monitor = document.createElement('pre')
        monitor.style.cssText =
          'position:fixed;left:8px;bottom:80px;color:#8fffee;padding:10px;background:#011928cf;z-index:6;pointer-events:none'
        document.body.append(monitor)
      }
    }
    if (e.code === 'BracketLeft') dev.freeze(-7)
    if (e.code === 'BracketRight') dev.freeze(7)
    if (e.code === 'Backslash') dev.resume()
  })
}
function animate(now: number) {
  frameTime = now - prev
  const delta = Math.min(0.08, (now - prev) / 1000)
  prev = now
  clock += delta
  soundtrack(state)
  if (monitor && state)
    monitor.textContent = [
      state.mapId +
        ' ' +
        state.phase +
        ' · ' +
        frameTime.toFixed(1) +
        ' ms · ' +
        view?.renderer.info.render.calls +
        ' draws',
      ...state.players
        .filter((p) => p.alive)
        .map(
          (p) =>
            p.name +
            ' v=' +
            [p.vx, p.vy, p.vz].map((x) => x.toFixed(1)).join('/') +
            ' Boden ' +
            (isGrounded(state!.mapId, state!.round, p, state!.time) ? p.y : '–') +
            ' Griff ' +
            p.holding +
            '/' +
            p.held +
            ' Kante ' +
            p.hang,
        ),
    ].join('\n')
  dockTime = Math.max(0, dockTime - delta)
  $('message').classList.toggle('dock', dockTime > 0 && state?.phase === 'score')
  if (!state || state.phase === 'lobby' || (state.phase === 'end' && dockTime <= 0))
    view?.terrace(state, id, skin, !!(modal.open && $('setup')), delta, clock, reduce)
  else if (view)
    view.draw(
      frozen ?? state,
      id,
      frozen || state.pause !== undefined ? 0 : delta,
      frozen ? freezeClock : clock,
      reduce,
      {
        jump: key('jump'),
        grab: key('grab'),
        push: key('push'),
      },
    )
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
  get: () => ({
    state,
    id,
    frameTime,
    quality,
    memory: view?.renderer.info.memory,
    render: view?.renderer.info.render,
    ragdolls: view?.ragdolls,
    framing: view?.framing(),
  }),
})
