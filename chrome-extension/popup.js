const DEFAULT_WEBHOOK =
  'https://script.google.com/macros/s/AKfycbxpY-nSAxuQ4m53VR_pprwgiqjjHx22BKvvsoRC5199nTbGGZ8oEKPlJdHi-FO-KMeMkw/exec';
const DEFAULT_SHEET = 'Data';

document.addEventListener('DOMContentLoaded', async () => {
  const sheetInput = document.getElementById('sheetName');
  const webhookInput = document.getElementById('webhookUrl');
  const saveBtn = document.getElementById('saveBtn');
  const saveMsg = document.getElementById('saveMsg');

  const stored = await chrome.storage.local.get(['webhookUrl', 'sheetName']);
  sheetInput.value = stored.sheetName || DEFAULT_SHEET;
  webhookInput.value = stored.webhookUrl || DEFAULT_WEBHOOK;

  saveBtn.addEventListener('click', async () => {
    await chrome.storage.local.set({
      sheetName: sheetInput.value.trim() || DEFAULT_SHEET,
      webhookUrl: webhookInput.value.trim() || DEFAULT_WEBHOOK,
    });
    saveMsg.style.display = 'block';
    setTimeout(() => {
      saveMsg.style.display = 'none';
    }, 2200);
  });
});
