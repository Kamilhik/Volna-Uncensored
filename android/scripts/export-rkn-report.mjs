import{readFile,writeFile}from'node:fs/promises';
const report=JSON.parse(await readFile('android/catalog/rkn-index.json','utf8'));
const tracks=JSON.parse(await readFile('android/catalog/records.json','utf8')).tracks;
const mapped=new Map(tracks.map(track=>[track.id,track]));
for(const artist of report.coverage.artists)artist.complete=artist.scanned>=artist.total;
for(const artist of report.coverage.artists)if(!artist.complete&&!report.failures.some(f=>f.startsWith(artist.name+':')))report.failures.push(artist.name+': partial catalog scan '+artist.scanned+'/'+artist.total);
await writeFile('android/catalog/rkn-index.json',JSON.stringify(report,null,2)+'\n');
const lines=[
 'НАЙДЕННЫЕ ТРЕКИ С ПОДТВЕРЖДЁННОЙ ПОМЕТКОЙ РКН',
 'Дата проверки: '+report.checkedAt,
 `Найдено ${report.count} отдельных ID/версий. Найдено аудио для ${report.withAudio}.`,
 `Проверено ID из внешних баз: ${report.coverage.catalogIds}; каталогов исполнителей: ${report.coverage.artists.length}; записей в этих каталогах: ${report.coverage.artists.reduce((n,a)=>n+a.scanned,0)}.`,
 'Перечень не исчерпывает все исторические удаления. Дубликаты из разных изданий сохранены с разными ID.',
 'Признак подтверждения: disclaimers содержит 65256e7f0ec8594f3459e3fa (трек) или 66aa55afdc3a4f20f02c2f0c (альбом) в открытом API Яндекс Музыки.',
 'Общая недоступность трека сама по себе не считалась блокировкой РКН.',
 '',
];
for(const [i,t]of report.tracks.entries()){
 const entry=mapped.get(t.id);
 lines.push(`${i+1}. ${t.artists} — ${t.title}${t.version?' ['+t.version+']':''}`,
  `   ID: ${t.id} | Аудио: ${entry?(entry.url.startsWith('asset:')?'добавлено в APK':'внешняя база'):'подходящая полная запись пока не найдена'}`,
  '   Карточка: https://music.yandex.ru/track/'+t.id,
  '   Подтверждение: https://api.music.yandex.net/tracks/'+t.id,
  ...(entry?.source?.url?['   Источник аудио: '+entry.source.url]:[]),'');
}
lines.push('Ограничения проверки:',...report.failures.map(f=>'• '+f),'',
 'Яндекс публикует агрегированную статистику удалений, не полный поимённый список:',
 'https://yandex.ru/support/music/ru/content-requirements/transparencyreport',
 'Базы: https://github.com/Hazzz895/FckCensorData и https://github.com/fcensor-data/FkCensorData',
 'Дополнительная база: https://github.com/Iakovyt/Yandex-Music-UnCensored-Data');
await writeFile('android/catalog/RKN-TRACKS.txt',lines.join('\n')+'\n');
console.log(`Exported ${report.count} records; ${report.withAudio} audio mappings`);
