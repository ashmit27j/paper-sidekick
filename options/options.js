const emailEl = document.getElementById('email');
const keyEl = document.getElementById('key');
const statusEl = document.getElementById('status');

chrome.storage.sync.get({ email: '', openalexKey: '' }).then(({ email, openalexKey }) => {
  emailEl.value = email;
  keyEl.value = openalexKey;
});

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = emailEl.value.trim();
  if (email && !emailEl.checkValidity()) {
    statusEl.style.color = '#b42318';
    statusEl.textContent = 'That email doesn’t look right.';
    return;
  }
  await chrome.storage.sync.set({ email, openalexKey: keyEl.value.trim() });
  statusEl.style.color = '#2f7a4f';
  statusEl.textContent = 'Saved';
  setTimeout(() => (statusEl.textContent = ''), 1800);
});
