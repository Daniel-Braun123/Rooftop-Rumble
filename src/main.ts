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
import { mode, duration, pulseAt } from './game/rounds'
import {
  colors,
  names,
  waves,
  heavyReady,
  dashCooldown,
  slamCooldown,
  target,
  escapeStart,
  escapeEnd,
  throwReady,
  empty,
  type State,
} from './game/arena.ts'
import { createScene } from './game/scene'
import { createSeededRandom } from './utils/random'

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
let quiet = pref.quiet === '1',
  reduce = pref.reduce ? pref.reduce === '1' : matchMedia('(prefers-reduced-motion:reduce)').matches
let audio: AudioContext | undefined
const rand = createSeededRandom(44)
function noise(length = 0.07, frequency = 950, vol = 0.18) {
  if (quiet || !audio || audio.state !== 'running') return
  const b = audio.createBuffer(1, Math.floor(audio.sampleRate * length), audio.sampleRate),
    v = b.getChannelData(0)
  for (let i = 0; i < v.length; i++) v[i] = (rand() * 2 - 1) * (1 - i / v.length) ** 2
  const src = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    gain = audio.createGain()
  filter.type = 'lowpass'
  filter.frequency.value = frequency
  gain.gain.value = vol
  src.buffer = b
  src.connect(filter).connect(gain).connect(audio.destination)
  src.start()
}
function tone(from: number, to: number, duration: number, type: OscillatorType, volume: number) {
  if (quiet || audio?.state !== 'running') return
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    now = audio.currentTime
  osc.type = type
  osc.frequency.setValueAtTime(from, now)
  osc.frequency.exponentialRampToValueAtTime(to, now + duration)
  gain.gain.setValueAtTime(0.001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(now + duration)
}
function actionSound(action: string) {
  switch (action) {
    case 'dash':
      noise(0.16, 3800, 0.25)
      break
    case 'dive':
      noise(0.12, 750, 0.28)
      break
    case 'counter':
    case 'brace':
      noise(0.11, 4800, 0.34)
      break
    case 'power':
    case 'combo':
    case 'slam':
      noise(0.26, 410, 0.84)
      noise(0.09, 2050, 0.28)
      break
    case 'spring':
      tone(155, 590, 0.21, 'sine', 0.13)
      break
    case 'vent':
      noise(0.35, 1850, 0.29)
      break
    case 'grab':
    case 'catch':
      tone(990, 370, 0.07, 'triangle', 0.11)
      noise(0.04, 3800, 0.24)
      break
    case 'save':
    case 'free':
      tone(350, 620, 0.13, 'triangle', 0.09)
      break
    case 'hit':
      tone(142, 51, 0.13, 'sine', 0.22)
      noise(0.095, 820, 0.56)
      break
    case 'throw':
      noise(0.18, 1320, 0.31)
      break
    case 'out':
      tone(270, 78, 0.28, 'triangle', 0.1)
      break
    default:
      noise(0.07, 1450, 0.2)
  }
}
document.addEventListener(
  'click',
  (e) => {
    if (!quiet) {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') void audio.resume()
    }
    if ((e.target as Element).closest('button')) noise(0.045, 2700)
  },
  true,
)
function soundIcon() {
  const text = quiet ? 'Ton einschalten' : 'Ton ausschalten'
  $('sound').innerHTML = icon(quiet ? 'mute' : 'sound')
  $('sound').title = text
  $('sound').setAttribute('aria-label', text)
}
soundIcon()
$('sound').onclick = () => {
  quiet = !quiet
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
  $('content').innerHTML = '<h2>' + title + '</h2>' + body
  $('error').textContent = ''
  if (!modal.open) modal.showModal()
}
modal.querySelector('button')!.onclick = () => modal.close()
modal.onclose = () => {
  listening = ''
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
const key = (k: string) =>
  bindings[k]
    .replace(/^Key/, '')
    .replace('Space', 'Leertaste')
    .replace('ShiftLeft', 'Shift')
    .replace('ShiftRight', 'R-Shift')
function settings() {
  open(
    'Einstellungen',
    '<div class="row"><span>Bewegung reduzieren</span><input aria-label="Bewegung reduzieren" type="checkbox" id="reduce" ' +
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
$('help').onclick = () =>
  open(
    'Steuerung',
    '<p>Bleib als Letzter auf dem Dach. Wer zuerst drei Runden gewinnt, holt den Sieg.</p>' +
      [
        [['up', 'left', 'down', 'right'].map(key).join(' '), 'Laufen und zielen'],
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
      ', um dich an der Kante festzuklammern. Greif einen hängenden Spieler und geh rückwärts, um ihn zu retten.</p><p>Die schraffierten Platten fallen nach zwei Sekunden. Links federt das Sprungtuch, rechts hebt dich die Lüftung an.</p>',
  )
let skin = Number(pref.skin || 0),
  pending = '',
  id = -1,
  lan = '',
  ws: WebSocket,
  state: State | undefined,
  view: ReturnType<typeof createScene> | undefined

$('retry').onclick = () => send({ type: 'retry' })
const send = (data: object) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(data))
}
function setup(mode: string, code = '') {
  open(
    mode === 'new' ? 'Raum erstellen' : 'Raum beitreten',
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
      '<button class="bar hot">' +
      (mode === 'new' ? 'Lobby öffnen' : 'Beitreten') +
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
    if (ws.readyState !== 1) {
      $('error').textContent = 'Server nicht verbunden.'
      return
    }
    send({ type: mode, code: ($('code') as HTMLInputElement)?.value.toUpperCase(), name: pref.nick, skin })
  }
  if (mode === 'join' && !code) $('code').focus()
  else username.focus()
}
$('create').onclick = () => setup('new')
$('join').onclick = () => setup('join')
$('practice').onclick = () => {
  if (ws.readyState === 1) send({ type: 'train', name: pref.nick, skin })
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
  state = undefined
  id = -1
  delete sessionStorage.session
  keys.clear()
  modal.close()
  $('home').hidden = false
  $('hud').hidden = $('lobby').hidden = $('exit').hidden = true
  document.body.classList.remove('playing')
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
    if (state) toast('Verbindung verloren. Verbinde erneut …')
    setTimeout(connect, 900)
  }
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.hello) {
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
      pending = ''
      id = msg.id
      lan = msg.lan
      sessionStorage.session = JSON.stringify({ key: msg.key, code: msg.code })
      modal.close()
      $('toast').textContent = ''
    }
    if (msg.state && id >= 0) update(msg.state)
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
    '<h2>Lobby</h2><div class="row"><div class="roomcode">' +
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
          (p.id === id ? ' (Du)' : '') +
          (p.id === s.host ? ' <b>Host</b>' : '') +
          '</span><b class="' +
          (p.ready ? 'yes' : '') +
          '">' +
          (!p.online ? 'Offline' : p.ready ? 'Bereit' : 'Wartet') +
          '</b></div>',
      )
      .join('') +
    '<div class="row seat"><b>Freier Platz</b></div>'.repeat(4 - s.players.length) +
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
function update(s: State) {
  const old = state
  state = s
  const game = s.phase !== 'lobby'
  $('exit').hidden = false
  $('lobby').hidden = game
  $('home').hidden = true
  $('hud').hidden = !game
  document.body.classList.toggle('playing', game)
  if (!game) {
    lobby(s)
    return
  }
  if (!view) {
    try {
      view = createScene()
    } catch (err) {
      console.error(err)
      toast('WebGL 2 fehlt. Bitte Hardwarebeschleunigung im Browser aktivieren.')
      return
    }
  }
  if (s.phase !== old?.phase) {
    noise(0.32, 520, 0.5)
    if (s.phase !== 'play') keys.clear()
    else input()
  }
  for (const p of s.players) {
    const prev = old?.players.find((a) => a.id === p.id)
    if (prev && p.flash > 0 && (p.flash > prev.flash || p.action !== prev.action)) {
      const hit = ['hit', 'power', 'counter', 'slam', 'throw', 'out'].includes(p.action)
      if (hit && p.id === id) view.impact()
      actionSound(p.action)
    }
    if (p.id === id && prev && prev.vy < -4 && p.y === 0) noise(0.09, 760, 0.3)
  }
  for (const t of waves)
    if (old && s.time >= t && old.time < t) {
      view.impact()
      noise(0.64, 390, 1)
    }
  const me = s.players.find((p) => p.id === id)!
  $('round').textContent = 'Runde ' + s.round
  $('alive').textContent = s.players.filter((p) => p.alive).length + ' aktiv'
  const seconds = Math.max(0, Math.ceil(duration - s.time))
  const variant = mode(s.round)
  $('variant').textContent = variant.title
  $('retry').hidden = !(s.training && !me.alive && s.phase === 'play')
  const combat = $('combat')
  combat.hidden = !me.alive || s.phase !== 'play'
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
  const scores = s.players
    .map(
      (p) =>
        '<div style="opacity:' +
        (p.alive ? 1 : 0.5) +
        '"><b style="background:' +
        colors[p.id] +
        '"></b><span>' +
        p.name +
        (p.id === id ? ' · DU' : '') +
        '</span>' +
        '<i class="won"></i>'.repeat(p.score) +
        '<i></i>'.repeat(3 - p.score) +
        '</div>',
    )
    .join('')
  if ($('scores').innerHTML !== scores) $('scores').innerHTML = scores
  const next = waves.find((t) => t > s.time) ?? Infinity
  const pulse = pulseAt(s.round, s.time)
  const warning =
    pulse && pulse.age < 0
      ? 'Druckwelle · Springen!'
      : next - s.time <= 2
        ? 'Einsturz in ' + Math.ceil(next - s.time) + ' s'
        : ''
  if (warning && warning !== $('warning').textContent) tone(580, 450, 0.12, 'triangle', 0.11)
  $('warning').textContent = s.phase === 'play' ? warning : ''
  const keysText = (...ks: string[]) => '<kbd>' + ks.map(key).join(' ') + '</kbd>'
  let hint =
    keysText('up', 'left', 'down', 'right') +
    ' Laufen ' +
    keysText('jump') +
    ' Springen ' +
    keysText('grab') +
    ' Greifen ' +
    keysText('push') +
    ' Schubsen ' +
    keysText('dodge') +
    ' Abwehr'
  if (me.y > 0.32 && me.slamCD <= 0 && me.stun <= 0 && me.cd <= 0)
    hint = keysText('push') + ' Aufprall · Gegner im Umkreis wegstoßen'
  else if (me.stun > 0 && me.impact === 'clash') hint = 'Gleichzeitig geschubst!'
  else if (me.stun > 0) hint = keysText('grab') + ' Zum Festhalten gedrückt halten'
  else if (me.parry > 0) hint = 'Parade aktiv'
  else if (me.follow > 0 && me.cd <= 0 && me.y >= 0)
    hint =
      target(s, me, 1.92)?.id === me.comboTarget
        ? keysText('push') + ' Jetzt Kombo treffen!'
        : 'Für die Kombo nachsetzen!'
  if (!me.alive) hint = 'Ausgeschieden · Du steigst in der nächsten Runde wieder ein'
  else if (me.hang > 0) hint = keysText('jump') + ' Hochziehen!'
  else if (me.held >= 0)
    hint = me.tried
      ? 'Gepackt!'
      : me.grip < escapeStart
        ? 'Gleich befreien …'
        : me.grip <= escapeEnd
          ? keysText('jump') + ' Jetzt befreien!'
          : 'Festgehalten'
  else if (me.holding >= 0)
    hint = s.players.some((q) => q.id === me.holding && q.hang > 0)
      ? 'Rückwärts gehen zum Retten'
      : me.grip >= heavyReady
        ? keysText('push') + ' Kraftwurf!'
        : me.grip >= throwReady
          ? keysText('push') + ' Werfen! ' + keysText('grab') + ' für Kraftwurf halten'
          : 'Halten …'
  if ($('actions').innerHTML !== hint) $('actions').innerHTML = hint
  const message = $('message')
  if (s.phase === 'count')
    message.innerHTML =
      '<div class="intro"><small>' +
      variant.title +
      '</small>' +
      Math.max(1, Math.ceil(s.wait)) +
      '<span>' +
      variant.hint +
      '</span></div>'
  else if (s.phase === 'play') message.textContent = ''
  else {
    const win = s.players.find((p) => p.id === s.winner)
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
        : 'Nächste Runde in ' + Math.ceil(s.wait) + ' s') +
      '</article>'
    if ($('again')) $('again').onclick = () => send({ type: 'again' })
  }
}
function input(edge = '') {
  if (state?.phase !== 'play') return
  const held = (k: string) => Number(keys.has(bindings[k]))
  send({
    ...empty(),
    type: 'input',
    x: held('right') - held('left'),
    z: held('down') - held('up'),
    grab: !!held('grab'),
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
  if (modal.open) return
  if (e.code === 'Escape' && state) {
    $('exit').click()
    return
  }
  if (
    !state ||
    (!Object.values(bindings).includes(e.code) && e.code !== 'ShiftRight') ||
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
function animate(now: number) {
  const delta = Math.min(0.08, (now - prev) / 1000)
  prev = now
  clock += delta
  if (view && state && state.phase !== 'lobby')
    view.draw(state, id, delta, clock, reduce, {
      jump: key('jump'),
      grab: key('grab'),
      push: key('push'),
    })
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
Object.defineProperty(window, '__THREE_GAME_DIAGNOSTICS__', {
  get: () => ({ state, id, render: view?.renderer.info.render, ragdolls: view?.ragdolls }),
})
