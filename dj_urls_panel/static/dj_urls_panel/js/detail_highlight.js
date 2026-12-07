// Highlight the static Usage Examples. The request and response blocks are filled later.
document.querySelectorAll(
    'pre.dcr-code-viewer__body code.language-html, pre.dcr-code-viewer__body code.language-python'
).forEach(function(el) {
    hljs.highlightElement(el);
});
