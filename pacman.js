// Pacman Game - Vanilla JS
// Grid: 20x20, tile size 30px. Cell-based movement with smooth transitions.

const COLS = 28;
const ROWS = 31;
const TILE_SIZE = 22; // must match CSS
const STEP_MS = 140; // movement tick duration; matches CSS transition
const FRIGHTENED_MS = 6000;

const TILE = {
    DOT: 0,
    WALL: 1,
    EMPTY: 2,
    SUPER: 3,
};

const DIRECTIONS = {
    LEFT: -1,
    RIGHT: 1,
    UP: -COLS,
    DOWN: COLS,
};

// Simple classic-like map (400 cells)
// 1 = wall, 0 = dot, 3 = super dot, 2 = empty
const LAYOUT = (() => {
    // Start with outer walls
    const arr = new Array(COLS * ROWS).fill(TILE.DOT);
    for (let c = 0; c < COLS; c++) {
        arr[c] = TILE.WALL;
        arr[(ROWS - 1) * COLS + c] = TILE.WALL;
    }
    for (let r = 0; r < ROWS; r++) {
        arr[r * COLS] = TILE.WALL;
        arr[r * COLS + (COLS - 1)] = TILE.WALL;
    }
    // Inner walls pattern
    const placeH = (row, startCol, length) => {
        for (let i = 0; i < length; i++) arr[row * COLS + (startCol + i)] = TILE.WALL;
    };
    const placeV = (col, startRow, length) => {
        for (let i = 0; i < length; i++) arr[(startRow + i) * COLS + col] = TILE.WALL;
    };
    // Simple classic-like but for 28x31; for full classic, replace with provided layout
    placeH(3, 2, 24);
    placeH(5, 2, 10);
    placeH(5, 16, 10);
    placeH(7, 4, 20);
    placeH(9, 6, 16);
    placeH(11, 6, 16);
    placeH(13, 4, 20);
    placeH(15, 2, 24);
    placeH(19, 2, 24);
    placeH(23, 2, 24);
    // verticals
    placeV(2, 3, 20);
    placeV(25, 3, 20);
    placeV(6, 7, 10);
    placeV(21, 7, 10);

    // Ghost house (empty area)
    const houseRows = [14, 15];
    const houseCols = [13, 14];
    houseRows.forEach(r => houseCols.forEach(c => arr[r * COLS + c] = TILE.EMPTY));
    // House boundary
    placeH(13, 12, 4);
    placeH(16, 12, 4);
    arr[15 * COLS + 13] = TILE.EMPTY; // entrance

    // Super dots
    arr[1 * COLS + 1] = TILE.SUPER;
    arr[1 * COLS + (COLS - 2)] = TILE.SUPER;
    arr[(ROWS - 2) * COLS + 1] = TILE.SUPER;
    arr[(ROWS - 2) * COLS + (COLS - 2)] = TILE.SUPER;

    // Ensure dots only on non-walls, keep EMPTY as empty
    for (let i = 0; i < arr.length; i++) {
        if (arr[i] !== TILE.WALL && arr[i] !== TILE.SUPER && arr[i] !== TILE.EMPTY) {
            arr[i] = TILE.DOT;
        }
    }
    return arr;
})();

// State
let gridEl, overlayEl;
let tiles = [];
let pacman, ghosts;
let score = 0;
let lives = 5;
let frightenedUntil = 0;
let inPlay = false;
let tickTimer = null;
let remainingDots = 0;

function indexToCoord(index){
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    return { row, col };
}
function coordToIndex(row,col){
    return row * COLS + col;
}
function canMoveTo(index){
    if (index < 0 || index >= COLS * ROWS) return false;
    return !tiles[index].classList.contains('wall');
}
function applyTransform(actor){
    const tx = actor.tx ?? 0;
    const ty = actor.ty ?? 0;
    const rot = actor.rot ?? 0;
    actor.el.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg)`;
}
function setActorPosition(actor){
    const { row, col } = indexToCoord(actor.pos);
    actor.tx = col * TILE_SIZE;
    actor.ty = row * TILE_SIZE;
    applyTransform(actor);
}
function setActorFacing(actor){
    if (!actor.dir) return;
    actor.rot = actor.dir === DIRECTIONS.RIGHT ? 0
        : actor.dir === DIRECTIONS.LEFT ? 180
        : actor.dir === DIRECTIONS.UP ? 270
        : 90;
    applyTransform(actor);
}
function createPacman(startPos){
    const el = document.createElement('div');
    el.className = 'actor pac mouth-open';
    const body = document.createElement('div');
    body.className = 'body';
    const eye = document.createElement('div');
    eye.className = 'eye';
    body.appendChild(eye);
    el.appendChild(body);
    gridEl.appendChild(el);
    const actor = { el, pos: startPos, dir: DIRECTIONS.LEFT, nextDir: DIRECTIONS.LEFT, tx:0, ty:0, rot:0 };
    setActorPosition(actor);
    setActorFacing(actor);
    return actor;
}
function createGhost(startPos, colorClass){
    const el = document.createElement('div');
    el.className = `actor ghost ${colorClass}`;
    const body = document.createElement('div');
    body.className = 'body';
    const eyeL = document.createElement('div');
    eyeL.className = 'eye left';
    const eyeR = document.createElement('div');
    eyeR.className = 'eye right';
    body.appendChild(eyeL); body.appendChild(eyeR);
    el.appendChild(body);
    gridEl.appendChild(el);
    const actor = { el, pos: startPos, dir: DIRECTIONS.LEFT, lastPos: startPos, colorClass, basePos: startPos, tx:0, ty:0, rot:0 };
    setActorPosition(actor);
    return actor;
}

function buildGrid(){
    gridEl.innerHTML = '';
    tiles = [];
    remainingDots = 0;
    gridEl.style.position = 'relative';
    gridEl.style.width = `${COLS*TILE_SIZE}px`;
    gridEl.style.height = `${ROWS*TILE_SIZE}px`;

    for (let i = 0; i < LAYOUT.length; i++) {
        const tile = document.createElement('div');
        tile.className = 'tile';
        const v = LAYOUT[i];
        if (v === TILE.WALL) tile.classList.add('wall');
        else if (v === TILE.SUPER) { tile.classList.add('super'); remainingDots++; }
        else if (v === TILE.DOT) { tile.classList.add('dot'); remainingDots++; }
        tiles.push(tile);
        gridEl.appendChild(tile);
    }
}

function findOpenStart(preferredList){
    for (const [r,c] of preferredList){
        const idx = coordToIndex(r,c);
        if (canMoveTo(idx)) return idx;
    }
    // fallback: first non-wall
    for (let i=0;i<tiles.length;i++){
        if (!tiles[i].classList.contains('wall')) return i;
    }
    return coordToIndex(1,1);
}

function updateScore(val){
    score = val;
    const scoreElLocal = document.querySelector('.score');
    scoreElLocal.textContent = `Score: ${score}`;
}
function updateLives(val){
    lives = val;
    const livesElLocal = document.querySelector('.lives');
    livesElLocal.textContent = `Lives: ${lives}`;
}

function handleInput(){
    document.addEventListener('keydown', (e) => {
        if (!inPlay) return;
        if (e.key === 'ArrowLeft') pacman.nextDir = DIRECTIONS.LEFT;
        else if (e.key === 'ArrowRight') pacman.nextDir = DIRECTIONS.RIGHT;
        else if (e.key === 'ArrowUp') pacman.nextDir = DIRECTIONS.UP;
        else if (e.key === 'ArrowDown') pacman.nextDir = DIRECTIONS.DOWN;
    });
}

function tryMove(position, dir){
    // Handle wrapping horizontally through tunnels
    const { row, col } = indexToCoord(position);
    const nextIndex = position + dir;
    if (dir === DIRECTIONS.LEFT && col === 0) {
        const wrap = coordToIndex(row, COLS - 1);
        return canMoveTo(wrap) ? wrap : position;
    }
    if (dir === DIRECTIONS.RIGHT && col === COLS - 1) {
        const wrap = coordToIndex(row, 0);
        return canMoveTo(wrap) ? wrap : position;
    }
    if (!canMoveTo(nextIndex)) return position;
    return nextIndex;
}

function stepPacman(){
    // Turn if possible
    const turned = tryMove(pacman.pos, pacman.nextDir);
    if (turned !== pacman.pos) pacman.dir = pacman.nextDir;
    // Move forward if possible
    const nextPos = tryMove(pacman.pos, pacman.dir);
    pacman.pos = nextPos;
    setActorPosition(pacman);
    setActorFacing(pacman);
    // Animate mouth opening/closing clearly
    if (pacman.el.classList.contains('mouth-open')){
        pacman.el.classList.remove('mouth-open');
        pacman.el.classList.add('mouth-closed');
    } else {
        pacman.el.classList.remove('mouth-closed');
        pacman.el.classList.add('mouth-open');
    }

    // Collect dots
    const tile = tiles[pacman.pos];
    if (tile.classList.contains('dot')){
        tile.classList.remove('dot');
        updateScore(score + 10);
        remainingDots--;
    } else if (tile.classList.contains('super')){
        tile.classList.remove('super');
        updateScore(score + 50);
        frightenedUntil = Date.now() + FRIGHTENED_MS;
        ghosts.forEach(g => g.el.classList.add('frightened'));
        remainingDots--;
    }
}

function distance(aIndex,bIndex){
    const a = indexToCoord(aIndex);
    const b = indexToCoord(bIndex);
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function possibleDirs(actor){
    const dirs = [DIRECTIONS.LEFT, DIRECTIONS.RIGHT, DIRECTIONS.UP, DIRECTIONS.DOWN];
    const rev = -actor.dir;
    return dirs.filter(d => {
        if (actor.dir && d === rev) return false; // avoid immediate reverse
        const to = tryMove(actor.pos, d);
        return to !== actor.pos;
    });
}

function chooseGhostDir(actor){
    const opts = possibleDirs(actor);
    if (opts.length === 0) return actor.dir; // stuck
    const isFrightened = Date.now() < frightenedUntil;
    const distToPac = distance(actor.pos, pacman.pos);
    if (isFrightened){
        // Run away: maximize distance
        let best = opts[0], bestDist = -1;
        for (const d of opts){
            const to = tryMove(actor.pos, d);
            const dist = distance(to, pacman.pos);
            if (dist > bestDist){ bestDist = dist; best = d; }
        }
        return best;
    } else {
        // Far: random movement; Close: chase
        if (distToPac > 6){
            return opts[Math.floor(Math.random()*opts.length)];
        } else {
            let best = opts[0], bestDist = Infinity;
            for (const d of opts){
                const to = tryMove(actor.pos, d);
                const dist = distance(to, pacman.pos);
                if (dist < bestDist){ bestDist = dist; best = d; }
            }
            return best;
        }
    }
}

function stepGhost(actor){
    // occasionally allow turning even if continuing is possible
    const canContinue = tryMove(actor.pos, actor.dir) !== actor.pos;
    if (!canContinue || Math.random() < 0.2){
        actor.dir = chooseGhostDir(actor);
    }
    actor.pos = tryMove(actor.pos, actor.dir);
    setActorPosition(actor);
    // Set eye pupil direction via CSS vars
    const dx = actor.dir === DIRECTIONS.RIGHT ? 1 : actor.dir === DIRECTIONS.LEFT ? -1 : 0;
    const dy = actor.dir === DIRECTIONS.DOWN ? 1 : actor.dir === DIRECTIONS.UP ? -1 : 0;
    actor.el.style.setProperty('--pupil-x', `${dx}px`);
    actor.el.style.setProperty('--pupil-y', `${dy}px`);
}

function checkCollisions(){
    const now = Date.now();
    const nowFright = now < frightenedUntil;
    ghosts.forEach(g => {
        const collided = g.pos === pacman.pos;
        if (!collided) return;
        if (nowFright){
            // Eat ghost: send back to base, add score
            updateScore(score + 200);
            g.pos = g.basePos;
            setActorPosition(g);
        } else {
            // Lose life
            handleDeath();
        }
    });
    if (now >= frightenedUntil){ ghosts.forEach(g => g.el.classList.remove('frightened')); }
}

function handleDeath(){
    updateLives(lives - 1);
    if (lives <= 0){
        endGame(false);
        return;
    }
    // Reset positions quickly
    pacman.pos = coordToIndex(GRID_SIZE - 2, 1);
    pacman.dir = DIRECTIONS.LEFT;
    pacman.nextDir = DIRECTIONS.LEFT;
    setActorPosition(pacman);
    ghosts.forEach((g, i) => {
        g.pos = g.basePos;
        g.dir = DIRECTIONS.LEFT;
        setActorPosition(g);
    });
}

function checkWin(){
    if (remainingDots <= 0){
        endGame(true);
    }
}

function gameTick(){
    if (!inPlay) return;
    stepPacman();
    ghosts.forEach(stepGhost);
    checkCollisions();
    checkWin();
}

function startLoop(){
    stopLoop();
    tickTimer = setInterval(gameTick, STEP_MS);
}
function stopLoop(){
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
}

function endGame(win){
    inPlay = false;
    stopLoop();
    const overlay = document.querySelector('.overlay');
    const overlayTitle = document.querySelector('.overlay-title');
    const overlaySubtitle = document.querySelector('.overlay-subtitle');
    overlay.classList.remove('hidden');
    overlayTitle.textContent = win ? 'You Win!' : 'Game Over';
    overlaySubtitle.textContent = `Final Score: ${score}`;
}

function resetGame(){
    updateScore(0);
    updateLives(5);
    frightenedUntil = 0;
    buildGrid();

    // Create actors
    const pacStart = findOpenStart([
        [ROWS-2, 1],
        [1, 1],
        [1, COLS-2],
        [ROWS-2, COLS-2],
        [10, 1]
    ]);
    pacman = createPacman(pacStart);
    ghosts = [
        createGhost(coordToIndex(14, 13), 'red'),
        createGhost(coordToIndex(14, 14), 'pink'),
        createGhost(coordToIndex(15, 13), 'cyan'),
        createGhost(coordToIndex(15, 14), 'orange'),
    ];

    setActorPosition(pacman);
    ghosts.forEach(setActorPosition);
}

function startGame(){
    inPlay = true;
    const overlay = document.querySelector('.overlay');
    overlay.classList.add('hidden');
    startLoop();
}

function wireUI(){
    const headerRestartBtn = document.querySelector('.restart');
    const overlayRestartBtn = document.querySelector('.overlay-restart');
    headerRestartBtn.addEventListener('click', () => {
        inPlay = false;
        stopLoop();
        resetGame();
        startGame();
    });
    overlayRestartBtn.addEventListener('click', () => {
        inPlay = false;
        stopLoop();
        resetGame();
        startGame();
    });
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
    gridEl = document.querySelector('.grid');
    overlayEl = document.querySelector('.overlay');
    buildGrid();
    resetGame();
    handleInput();
    wireUI();
    startGame();
});
