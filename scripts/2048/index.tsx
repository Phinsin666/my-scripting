import {
  Navigation,
  NavigationStack,
  NavigationLink,
  Script,
  VStack,
  HStack,
  ZStack,
  Text,
  Button,
  Spacer,
  RoundedRectangle,
  List,
  Section,
  useState,
  useEffect,
  DragGesture,
} from "scripting"
import type { Color } from "scripting"

// ================== 常量 ==================
const SIZE = 4
const MAX_UNDO = 3
const TILE = 72
const GAP = 8
const BOARD_PX = TILE * SIZE + GAP * (SIZE + 1)
const RANK_KEY = "game2048_leaderboard"
const GAME_KEY = "game2048_current_game" // 当前对局进度（本机）
const RANK_LIMIT = 20

type Dir = "up" | "down" | "left" | "right"

type Snapshot = { board: number[]; score: number }

type GameState = {
  board: number[]
  score: number
  moves: number
  history: Snapshot[] // 最多保存 MAX_UNDO 步
  undosLeft: number // 本局剩余撤回次数
  won: boolean // 是否已经提示过 2048
  over: boolean
  recorded: boolean // 本局是否已记入排行
}

type RankRecord = {
  score: number
  maxTile: number
  moves: number
  undosUsed: number
  date: number
}

// ================== 游戏逻辑 ==================
function emptyCells(board: number[]): number[] {
  const res: number[] = []
  board.forEach((v, i) => {
    if (v === 0) res.push(i)
  })
  return res
}

function addRandomTile(board: number[]): number[] {
  const empties = emptyCells(board)
  if (empties.length === 0) return board
  const next = board.slice()
  const idx = empties[Math.floor(Math.random() * empties.length)]
  next[idx] = Math.random() < 0.9 ? 2 : 4
  return next
}

// 取出某方向上的一行（按"朝向移动方向"排列）对应的下标
function lineIndices(dir: Dir, line: number): number[] {
  const idx: number[] = []
  for (let k = 0; k < SIZE; k++) {
    switch (dir) {
      case "left":
        idx.push(line * SIZE + k)
        break
      case "right":
        idx.push(line * SIZE + (SIZE - 1 - k))
        break
      case "up":
        idx.push(k * SIZE + line)
        break
      case "down":
        idx.push((SIZE - 1 - k) * SIZE + line)
        break
    }
  }
  return idx
}

// 把一行向前压缩并合并
function slideLine(values: number[]): { line: number[]; gained: number } {
  const nums = values.filter((v) => v !== 0)
  const out: number[] = []
  let gained = 0
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2
      out.push(merged)
      gained += merged
      i++
    } else {
      out.push(nums[i])
    }
  }
  while (out.length < SIZE) out.push(0)
  return { line: out, gained }
}

function move(board: number[], dir: Dir): { board: number[]; gained: number; moved: boolean } {
  const next = board.slice()
  let gained = 0
  let moved = false
  for (let l = 0; l < SIZE; l++) {
    const idx = lineIndices(dir, l)
    const { line, gained: g } = slideLine(idx.map((i) => board[i]))
    gained += g
    idx.forEach((i, k) => {
      if (next[i] !== line[k]) moved = true
      next[i] = line[k]
    })
  }
  return { board: next, gained, moved }
}

function canMove(board: number[]): boolean {
  if (emptyCells(board).length > 0) return true
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = board[r * SIZE + c]
      if (c + 1 < SIZE && board[r * SIZE + c + 1] === v) return true
      if (r + 1 < SIZE && board[(r + 1) * SIZE + c] === v) return true
    }
  }
  return false
}

// 读取上次未完成的对局；没有、已结束或数据异常时开新局
function loadSavedGame(): GameState {
  try {
    const g = Storage.get<GameState>(GAME_KEY)
    if (
      g &&
      Array.isArray(g.board) &&
      g.board.length === SIZE * SIZE &&
      typeof g.score === "number" &&
      !g.over
    ) {
      return {
        ...g,
        history: Array.isArray(g.history) ? g.history.slice(-MAX_UNDO) : [],
        undosLeft: typeof g.undosLeft === "number" ? g.undosLeft : MAX_UNDO,
      }
    }
  } catch {}
  return newGame()
}

function newGame(): GameState {
  let board = new Array(SIZE * SIZE).fill(0)
  board = addRandomTile(addRandomTile(board))
  return {
    board,
    score: 0,
    moves: 0,
    history: [],
    undosLeft: MAX_UNDO,
    won: false,
    over: false,
    recorded: false,
  }
}

// ================== 排行（iCloud 同步 + 本机缓存） ==================
// 排行保存在 iCloud Documents/2048-data/leaderboard.json，iPhone / iPad / Mac 共用；
// 同时在本机 Storage 留一份缓存（iCloud 不可用时也能玩）。读取时把两边合并去重。
const CLEARED_KEY = "game2048_cleared_at"

type RankFile = { records: RankRecord[]; clearedAt: number }

function cloudFilePath(): string | null {
  try {
    if (!FileManager.isiCloudEnabled) return null
    return FileManager.iCloudDocumentsDirectory + "/2048-data/leaderboard.json"
  } catch {
    return null
  }
}

async function readCloud(): Promise<RankFile> {
  const empty: RankFile = { records: [], clearedAt: 0 }
  const path = cloudFilePath()
  if (!path) return empty
  try {
    // 文件可能还只在云端，先尝试下载（不存在时会失败，忽略即可）
    try {
      if (FileManager.isFileStoredIniCloud(path) && !FileManager.isiCloudFileDownloaded(path)) {
        await FileManager.downloadFileFromiCloud(path)
      }
    } catch {}
    if (!(await FileManager.exists(path))) return empty
    const data = JSON.parse(await FileManager.readAsString(path))
    return {
      records: Array.isArray(data?.records) ? data.records : [],
      clearedAt: typeof data?.clearedAt === "number" ? data.clearedAt : 0,
    }
  } catch {
    return empty
  }
}

async function writeCloud(file: RankFile) {
  const path = cloudFilePath()
  if (!path) return
  try {
    const dir = path.slice(0, path.lastIndexOf("/"))
    if (!(await FileManager.exists(dir))) await FileManager.createDirectory(dir, true)
    await FileManager.writeAsString(path, JSON.stringify(file))
  } catch {}
}

function mergeRanks(lists: RankRecord[][], clearedAt: number): RankRecord[] {
  const map = new Map<string, RankRecord>()
  for (const list of lists) {
    for (const r of list) {
      if (!r || typeof r.score !== "number" || r.date <= clearedAt) continue
      map.set(`${r.date}-${r.score}`, r)
    }
  }
  return [...map.values()]
    .sort((a, b) => b.score - a.score || a.date - b.date)
    .slice(0, RANK_LIMIT)
}

// 读取并同步：合并云端与本机，再写回两边
async function loadRanks(): Promise<RankRecord[]> {
  const cloud = await readCloud()
  const local = Storage.get<RankRecord[]>(RANK_KEY) ?? []
  const clearedAt = Math.max(cloud.clearedAt, Storage.get<number>(CLEARED_KEY) ?? 0)
  const merged = mergeRanks([cloud.records, local], clearedAt)
  Storage.set(RANK_KEY, merged)
  Storage.set(CLEARED_KEY, clearedAt)
  if (JSON.stringify(merged) !== JSON.stringify(cloud.records) || clearedAt !== cloud.clearedAt) {
    await writeCloud({ records: merged, clearedAt })
  }
  return merged
}

// 保存一局，返回该局名次（0 表示没进前 RANK_LIMIT）
async function saveRecord(game: GameState): Promise<number> {
  if (game.score <= 0) return 0
  const rec: RankRecord = {
    score: game.score,
    maxTile: Math.max(...game.board),
    moves: game.moves,
    undosUsed: MAX_UNDO - game.undosLeft,
    date: Date.now(),
  }
  const cloud = await readCloud()
  const local = Storage.get<RankRecord[]>(RANK_KEY) ?? []
  const clearedAt = Math.max(cloud.clearedAt, Storage.get<number>(CLEARED_KEY) ?? 0)
  const merged = mergeRanks([cloud.records, local, [rec]], clearedAt)
  Storage.set(RANK_KEY, merged)
  Storage.set(CLEARED_KEY, clearedAt)
  await writeCloud({ records: merged, clearedAt })
  return merged.findIndex((r) => r.date === rec.date && r.score === rec.score) + 1
}

async function clearRanks() {
  const clearedAt = Date.now()
  Storage.set(RANK_KEY, [])
  Storage.set(CLEARED_KEY, clearedAt)
  await writeCloud({ records: [], clearedAt })
}

function formatDate(ts: number): string {
  const d = new Date(ts)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// ================== 外观 ==================
const TILE_COLORS: Record<number, [Color, Color]> = {
  0: ["#cdc1b4", "#cdc1b4"],
  2: ["#eee4da", "#776e65"],
  4: ["#ede0c8", "#776e65"],
  8: ["#f2b179", "#f9f6f2"],
  16: ["#f59563", "#f9f6f2"],
  32: ["#f67c5f", "#f9f6f2"],
  64: ["#f65e3b", "#f9f6f2"],
  128: ["#edcf72", "#f9f6f2"],
  256: ["#edcc61", "#f9f6f2"],
  512: ["#edc850", "#f9f6f2"],
  1024: ["#edc53f", "#f9f6f2"],
  2048: ["#edc22e", "#f9f6f2"],
}

function tileColors(v: number): [Color, Color] {
  return TILE_COLORS[v] ?? ["#3c3a32", "#f9f6f2"]
}

function fontSizeFor(v: number): number {
  if (v < 100) return 34
  if (v < 1000) return 28
  if (v < 10000) return 22
  return 18
}

function Tile({ value }: { value: number }) {
  const [bg, fg] = tileColors(value)
  return (
    <ZStack frame={{ width: TILE, height: TILE }}>
      <RoundedRectangle cornerRadius={6} fill={bg} />
      {value > 0 ? (
        <Text
          font={fontSizeFor(value)}
          fontWeight="bold"
          foregroundStyle={fg}
          lineLimit={1}
          minScaleFactor={0.5}
        >
          {String(value)}
        </Text>
      ) : null}
    </ZStack>
  )
}

function ScoreBox({ title, value }: { title: string; value: number | string }) {
  return (
    <ZStack frame={{ width: 90, height: 52 }}>
      <RoundedRectangle cornerRadius={6} fill="#bbada0" />
      <VStack spacing={2}>
        <Text font={12} fontWeight="semibold" foregroundStyle="#eee4da">
          {title}
        </Text>
        <Text font={20} fontWeight="bold" foregroundStyle="#ffffff" lineLimit={1} minScaleFactor={0.5}>
          {String(value)}
        </Text>
      </VStack>
    </ZStack>
  )
}

// ================== 排行榜页面 ==================
function LeaderboardView() {
  const [ranks, setRanks] = useState<RankRecord[]>(Storage.get<RankRecord[]>(RANK_KEY) ?? [])
  const [syncing, setSyncing] = useState(true)

  async function refresh() {
    setSyncing(true)
    setRanks(await loadRanks())
    setSyncing(false)
  }

  useEffect(() => {
    refresh()
  }, [])

  async function clearAll() {
    const ok = await Dialog.confirm({
      title: "清空排行",
      message: "确定要删除所有记录吗？所有设备上的排行都会被清空，且不可恢复。",
    })
    if (ok) {
      await clearRanks()
      setRanks([])
    }
  }

  return (
    <List
      navigationTitle="排行"
      refreshable={refresh}
      toolbar={{
        topBarTrailing: (
          <Button title="清空" role="destructive" action={clearAll} disabled={ranks.length === 0} />
        ),
      }}
    >
      <Text font="caption" foregroundStyle="secondaryLabel">
        {cloudFilePath()
          ? syncing ? "正在与 iCloud 同步…" : "☁️ 已通过 iCloud 同步，下拉可刷新"
          : "⚠️ iCloud 不可用，仅显示本机记录"}
      </Text>
      {ranks.length === 0 ? (
        <Text foregroundStyle="secondaryLabel">还没有记录，快去玩一局吧！</Text>
      ) : (
        <Section header={<Text>前 {RANK_LIMIT} 名（按分数）</Text>}>
          {ranks.map((r, i) => (
            <HStack key={`${r.date}-${i}`}>
              <Text font={20} fontWeight="bold" frame={{ width: 44 }}>
                {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
              </Text>
              <VStack alignment="leading" spacing={2}>
                <Text font="headline">{r.score} 分</Text>
                <Text font="caption" foregroundStyle="secondaryLabel">
                  最大方块 {r.maxTile} · {r.moves} 步 · 撤回 {r.undosUsed} 次
                </Text>
              </VStack>
              <Spacer />
              <Text font="caption2" foregroundStyle="secondaryLabel">
                {formatDate(r.date)}
              </Text>
            </HStack>
          ))}
        </Section>
      )}
    </List>
  )
}

// ================== 主界面 ==================
function GameView() {
  const dismiss = Navigation.useDismiss()
  const [game, setGame] = useState<GameState>(loadSavedGame())

  // 每次局面变化都保存进度，关闭后再打开可继续
  useEffect(() => {
    Storage.set(GAME_KEY, game)
  }, [game])
  const [best, setBest] = useState<number>((Storage.get<RankRecord[]>(RANK_KEY) ?? [])[0]?.score ?? 0)

  useEffect(() => {
    loadRanks().then((list) => {
      const top = list[0]?.score ?? 0
      setBest((b) => Math.max(b, top))
    })
  }, [])

  function handleMove(dir: Dir) {
    if (game.over) return
    const res = move(game.board, dir)
    if (!res.moved) return

    const history = [...game.history, { board: game.board, score: game.score }].slice(-MAX_UNDO)
    const board = addRandomTile(res.board)
    const score = game.score + res.gained
    const next: GameState = {
      ...game,
      board,
      score,
      moves: game.moves + 1,
      history,
    }

    if (score > best) setBest(score)

    if (!next.won && board.includes(2048)) {
      next.won = true
      Dialog.alert({ title: "🎉 你合成了 2048！", message: "可以继续挑战更高分。" })
    }

    if (!canMove(board)) {
      next.over = true
      next.recorded = true
      saveRecord(next).then((rank) => {
        Dialog.alert({
          title: "游戏结束",
          message: `本局得分 ${score}${rank > 0 ? `，排名第 ${rank}` : ""}。`,
        })
      })
    }

    setGame(next)
  }

  function undo() {
    if (game.undosLeft <= 0 || game.history.length === 0 || game.recorded) return
    const prev = game.history[game.history.length - 1]
    setGame({
      ...game,
      board: prev.board,
      score: prev.score,
      moves: game.moves + 1,
      history: game.history.slice(0, -1),
      undosLeft: game.undosLeft - 1,
      over: false,
    })
  }

  async function restart() {
    if (!game.recorded && game.score > 0) {
      const ok = await Dialog.confirm({
        title: "重新开始",
        message: `当前得分 ${game.score} 将记入排行，确定重新开始吗？`,
      })
      if (!ok) return
      await saveRecord(game)
    }
    setGame(newGame())
  }

  function onSwipe(details: any) {
    const dx: number = details?.translation?.width ?? 0
    const dy: number = details?.translation?.height ?? 0
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return
    if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? "right" : "left")
    else handleMove(dy > 0 ? "down" : "up")
  }

  const canUndo = game.undosLeft > 0 && game.history.length > 0 && !game.recorded

  const rows: number[][] = []
  for (let r = 0; r < SIZE; r++) rows.push(game.board.slice(r * SIZE, r * SIZE + SIZE))

  return (
    <VStack
      spacing={16}
      padding
      navigationTitle="2048"
      toolbar={{
        topBarLeading: <Button title="关闭" action={dismiss} />,
        topBarTrailing: (
          <NavigationLink destination={<LeaderboardView />}>
            <Text>🏆 排行</Text>
          </NavigationLink>
        ),
      }}
    >
      <HStack spacing={10}>
        <ScoreBox title="分数" value={game.score} />
        <ScoreBox title="最高" value={best} />
        <ScoreBox title="步数" value={game.moves} />
      </HStack>

      <HStack spacing={12}>
        <Button
          title={`撤回 (${game.undosLeft}/${MAX_UNDO})`}
          systemImage="arrow.uturn.backward"
          action={undo}
          disabled={!canUndo}
          keyboardShortcut={{ key: "z", modifiers: ["command"] }}
          buttonStyle="bordered"
        />
        <Button
          title="新游戏"
          systemImage="arrow.clockwise"
          action={restart}
          buttonStyle="borderedProminent"
        />
      </HStack>

      {/* 棋盘：支持滑动手势 */}
      <ZStack
        frame={{ width: BOARD_PX, height: BOARD_PX }}
        contentShape="rect"
        gesture={DragGesture({ minDistance: 15 }).onEnded(onSwipe)}
      >
        <RoundedRectangle cornerRadius={10} fill="#bbada0" />
        <VStack spacing={GAP}>
          {rows.map((row, r) => (
            <HStack key={`r${r}`} spacing={GAP}>
              {row.map((v, c) => (
                <Tile key={`c${r}-${c}`} value={v} />
              ))}
            </HStack>
          ))}
        </VStack>
      </ZStack>

      {game.over ? (
        <Text font="headline" foregroundStyle="#f65e3b">
          游戏结束 —— 点击「新游戏」再来一局
        </Text>
      ) : (
        <Text font="footnote" foregroundStyle="secondaryLabel">
          滑动棋盘、点方向键，或用键盘 ↑↓←→（⌘Z 撤回）
        </Text>
      )}

      {/* 方向键（备用操作） */}
      <VStack spacing={6}>
        <Button title="" systemImage="arrow.up" action={() => handleMove("up")} buttonStyle="bordered" keyboardShortcut={{ key: "upArrow", modifiers: [] }} />
        <HStack spacing={40}>
          <Button title="" systemImage="arrow.left" action={() => handleMove("left")} buttonStyle="bordered" keyboardShortcut={{ key: "leftArrow", modifiers: [] }} />
          <Button title="" systemImage="arrow.right" action={() => handleMove("right")} buttonStyle="bordered" keyboardShortcut={{ key: "rightArrow", modifiers: [] }} />
        </HStack>
        <Button title="" systemImage="arrow.down" action={() => handleMove("down")} buttonStyle="bordered" keyboardShortcut={{ key: "downArrow", modifiers: [] }} />
      </VStack>

      <Spacer />
    </VStack>
  )
}

function App() {
  return (
    <NavigationStack interactiveDismissDisabled>
      <GameView />
    </NavigationStack>
  )
}

async function run() {
  await Navigation.present({
    element: <App />,
    // 全屏展示：在棋盘上向下滑不会关闭游戏，只能点「关闭」退出
    modalPresentationStyle: "fullScreen",
  })
  Script.exit()
}

run()
