document.getElementById('queueOpen').addEventListener('click',event=>{
    event.preventDefault();
    browser.runtime.sendMessage({queue:'open'});
});
