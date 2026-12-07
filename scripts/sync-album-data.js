const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const childProcess = require('node:child_process');
const { createHash } = require('node:crypto');

const projectRoot = path.resolve(__dirname, '..');
const dataPath = path.join(projectRoot, 'assets', 'data', 'memories.js');
const albumDirectory = path.join(projectRoot, 'assets', 'gzc_jy_Img', 'AlbumImg', 'EatTog');
const introDirectory = path.join(albumDirectory, 'AnimotionImg');
const albumId = 'eat-together';

const thumbnailScript = path.join(__dirname, 'generate-album-thumbnails.ps1');
function generatePreviews(parameters) {
    for (const executable of ['powershell.exe', 'pwsh']) {
        try {
            childProcess.execFileSync(executable, [
                '-NoProfile',
                '-ExecutionPolicy',
                'Bypass',
                '-File',
                thumbnailScript,
                ...parameters
            ], { cwd: projectRoot, stdio: 'inherit' });
            return;
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
    }
    throw new Error('未找到 PowerShell，无法生成相册预览图。');
}
generatePreviews([]);
generatePreviews([
    '-SourceRelativePath', 'assets/gzc_jy_Img/AlbumImg/EatTog/AnimotionImg',
    '-TargetFolder', 'optimized',
    '-MaxWidth', '960',
    '-MaxHeight', '720',
    '-JpegQuality', '78'
]);

const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(dataPath, 'utf8'), context, { filename: dataPath });

const data = JSON.parse(JSON.stringify(context.window.MEMORY_DATA));
const managedPhotoIds = new Set(
    data.photos
        .filter(photo => photo.albumIds?.includes(albumId))
        .map(photo => photo.id)
);

function imageFilesIn(directory) {
    return fs.readdirSync(directory, { withFileTypes: true })
        .filter(entry => entry.isFile() && /\.(?:jpe?g|png|webp)$/i.test(entry.name))
        .map(entry => entry.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
const imageFiles = imageFilesIn(albumDirectory);

function createPhoto(filename) {
    const stem = filename.replace(/\.[^.]+$/, '');
    const [dateText, sequence = '1'] = stem.split('.');
    if (!/^\d{8}$/.test(dateText)) {
        throw new Error(`相册图片名必须以 YYYYMMDD 开头：${filename}`);
    }

    const date = `${dateText.slice(0, 4)}-${dateText.slice(4, 6)}-${dateText.slice(6, 8)}`;
    return {
        id: `meal-${dateText}-${sequence}`,
        src: `assets/gzc_jy_Img/AlbumImg/EatTog/${filename}`,
        thumbnailSrc: `assets/gzc_jy_Img/AlbumImg/EatTog/Thumbnails/${stem}.jpg`,
        alt: `一起吃过的饭 · ${date.replaceAll('-', '.')}（${sequence}）`,
        date,
        albumIds: [albumId]
    };
}

const albumPhotos = imageFiles.map(createPhoto);
data.introImages = imageFilesIn(introDirectory).map((filename, index) => {
    const optimizedName = filename.replace(/\.[^.]+$/, '.jpg');
    const optimizedPath = path.join(introDirectory, 'optimized', optimizedName);
    const version = createHash('sha256').update(fs.readFileSync(optimizedPath))
        .digest('hex').slice(0, 12);
    return {
        src: `assets/gzc_jy_Img/AlbumImg/EatTog/AnimotionImg/optimized/${optimizedName}?v=${version}`,
        alt: `相册开场动画 ${String(index + 1).padStart(2, '0')}`
    };
});
const album = {
    id: albumId,
    title: '一起吃过的饭',
    subtitle: '爱就是一起吃好多顿饭',
    coverPhotoId: albumPhotos.at(-1)?.id || '',
    photoIds: albumPhotos.map(photo => photo.id)
};

data.events = data.events.map(event => ({
    ...event,
    photoIds: (event.photoIds || []).filter(id => !managedPhotoIds.has(id)),
    albumIds: (event.albumIds || []).filter(id => id !== albumId)
}));
data.albums = [
    ...data.albums.filter(item => item.id !== albumId),
    album
];
data.photos = [
    ...data.photos.filter(photo => !photo.albumIds?.includes(albumId)),
    ...albumPhotos
];

const output = '// 日历事件与相册数据源；故事线节点独立维护在 assets/data/story.js。\n' +
    `window.MEMORY_DATA = Object.freeze(${JSON.stringify(data, null, 4)});\n`;

fs.writeFileSync(dataPath, output, 'utf8');
console.log(`已同步 ${albumPhotos.length} 张 EatTog 根目录照片。`);
console.log(`已同步 ${data.introImages.length} 张压缩开场动画照片。`);
