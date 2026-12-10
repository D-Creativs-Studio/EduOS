// Retry for offline.html: checks EduOS can really be reached (Wi-Fi with no
// internet still counts as "online"), then reloads the page that failed.
;(function () {
  var button = document.getElementById('retry')
  var icon = document.getElementById('retry-icon')
  var label = document.getElementById('retry-label')
  var status = document.getElementById('status')
  var busy = false

  function check(auto) {
    if (busy) return
    busy = true
    button.disabled = true
    icon.setAttribute('class', 'spin')
    label.textContent = 'Checking…'
    var controller = new AbortController()
    var timer = setTimeout(function () { controller.abort() }, 5000)
    fetch('/favicon.svg?ping=' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: controller.signal })
      .then(function (res) {
        if (res.ok) location.reload()
        else throw new Error('offline')
      })
      .catch(function () {
        if (!auto) status.textContent = 'Still no connection. Check your data or Wi-Fi, then try again.'
      })
      .finally(function () {
        clearTimeout(timer)
        busy = false
        button.disabled = false
        icon.removeAttribute('class')
        label.textContent = 'Try again'
      })
  }

  button.addEventListener('click', function () { check(false) })
  window.addEventListener('online', function () { check(true) })
  setInterval(function () { check(true) }, 15000)
})()
