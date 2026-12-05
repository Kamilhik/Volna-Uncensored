const enabled=document.getElementById('enabled'),status=document.getElementById('status');
const labels={connected:'Discord подключён',disabled:'RPC выключен','needs-id':'Укажите Application ID',connecting:'Подключаем Discord…',unavailable:'Discord не запущен. Подключение повторится автоматически.',rejected:'Discord отклонил запрос. Проверьте Application ID.'};
window.volnaRpcSettings.get().then(value=>{enabled.checked=value.enabled;status.textContent=labels[value.status]??'';});
document.getElementById('save').addEventListener('click',async()=>{try{const value=await window.volnaRpcSettings.set({enabled:enabled.checked});status.textContent='Сохранено. '+(labels[value.status]??'');}catch{status.textContent='Не удалось сохранить настройку.';}});
