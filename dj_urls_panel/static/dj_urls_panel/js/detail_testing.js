const requestPanel = document.getElementById('dj-urls-panel-request');
const { basePattern, baseUrl, executeRequestUrl, csrfToken } = requestPanel.dataset;
const serializerFields = JSON.parse(
    document.getElementById('dj-urls-panel-serializer-fields').textContent
);

const methodSelect = document.getElementById('test-method');
const authTypeSelect = document.getElementById('auth-type');
const methodsWithBody = ['POST', 'PUT', 'PATCH'];

function updateBodyVisibility() {
    document.getElementById('body-row').style.display = methodsWithBody.includes(methodSelect.value)
        ? ''
        : 'none';
}

methodSelect.addEventListener('change', function() {
    updateBodyVisibility();
    updateCurlCommand();
});

authTypeSelect.addEventListener('change', function() {
    const option = authTypeSelect.selectedOptions[0];
    const input = document.getElementById('auth-value');
    input.disabled = !option.value || option.value === 'session';
    input.placeholder = option.dataset.placeholder;
    if (input.disabled) {
        input.value = '';
    }
    updateCurlCommand();
});

requestPanel.addEventListener('input', function(event) {
    if (event.target.matches('.url-param-input, .query-param-key, .query-param-value')) {
        updateUrlWithParams();
    } else if (event.target.matches('#auth-value, #request-body, .header-key, .header-value')) {
        updateCurlCommand();
    }
});

function cleanRegexSyntax(url) {
    // Clean up regex syntax that remains after parameter replacement
    // This converts regex patterns into actual URLs suitable for testing

    // Unescape common escaped characters (e.g., \. becomes .)
    url = url.replace(/\\([.])/g, '$1');

    // Remove regex quantifiers that are now meaningless
    // /? means "optional slash" - keep the slash
    url = url.replace(/\/\?/g, '/');

    // Remove trailing $ anchor if present
    url = url.replace(/\$$/g, '');

    // Remove leading ^ anchor if present
    url = url.replace(/^\^/g, '');

    return url;
}

function getQueryParams() {
    // Ordered list of [key, value] pairs - order matters for a stable query
    // string, and duplicate keys are legal in query strings so we don't
    // dedupe into an object like getHeaders() does.
    const params = [];
    document.querySelectorAll('.query-param-row').forEach(function(row) {
        const key = row.querySelector('.query-param-key').value.trim();
        const value = row.querySelector('.query-param-value').value;
        if (key) {
            params.push([key, value]);
        }
    });
    return params;
}

function buildQueryString(params) {
    if (!params.length) {
        return '';
    }
    return '?' + params
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join('&');
}

function updateUrlWithParams() {
    let url = basePattern;
    document.querySelectorAll('.url-param-input').forEach(function(input) {
        const paramName = input.dataset.paramName;
        const value = input.value || '<' + paramName + '>';

        // Escape special regex characters in paramName for use in RegExp
        const escapedParamName = paramName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        // IMPORTANT: Do regex-style replacements FIRST to avoid matching <name> inside (?P<name>...)
        // Replace regex-style named groups: (?P<name>pattern)
        // This matches the entire (?P<name>...) including the regex pattern inside
        url = url.replace(new RegExp('\\(\\?P<' + escapedParamName + '>[^)]+\\)', 'g'), value);

        // Then replace Django path-style parameters: <type:name> or <name>
        url = url.replace(new RegExp('<[^:>]*:?' + escapedParamName + '>', 'g'), value);
    });

    // Clean up any remaining regex syntax
    url = cleanRegexSyntax(url);

    document.getElementById('test-url').value = baseUrl + url + buildQueryString(getQueryParams());

    // Update cURL command when URL or query parameters change
    updateCurlCommand();

    // Update send button state
    updateSendButtonState();
}

function clearUrlParam(btn) {
    const row = btn.parentElement;
    const input = row.querySelector('.url-param-input');
    if (input) {
        input.value = '';
        updateUrlWithParams();
    }
}

function hasUnfilledParameters() {
    // Check if any parameter inputs are empty
    let hasEmpty = false;
    document.querySelectorAll('.url-param-input').forEach(function(input) {
        if (!input.value || input.value.trim() === '') {
            hasEmpty = true;
        }
    });
    return hasEmpty;
}

function updateSendButtonState() {
    const sendButton = document.getElementById('send-request-btn');
    const warningMessage = document.getElementById('param-warning');

    if (hasUnfilledParameters()) {
        sendButton.disabled = true;
        if (warningMessage) {
            warningMessage.style.display = 'block';
        }
    } else {
        sendButton.disabled = false;
        if (warningMessage) {
            warningMessage.style.display = 'none';
        }
    }
}

function appendBlankRow(containerId) {
    const container = document.getElementById(containerId);
    const row = container.firstElementChild.cloneNode(true);
    row.querySelectorAll('input').forEach(input => input.value = '');
    container.appendChild(row);
}

function addHeader() {
    appendBlankRow('headers-container');
    updateCurlCommand();
}

function removeHeader(btn) {
    const row = btn.parentElement;
    const container = row.parentElement;
    if (container.children.length > 1) {
        row.remove();
    } else {
        // Clear the inputs instead of removing the last row
        row.querySelectorAll('input').forEach(input => input.value = '');
    }
    updateCurlCommand();
}

function addQueryParam() {
    appendBlankRow('query-params-container');
    updateUrlWithParams();
}

function removeQueryParam(btn) {
    const row = btn.parentElement;
    const container = row.parentElement;
    if (container.children.length > 1) {
        row.remove();
    } else {
        // Clear the inputs instead of removing the last row
        row.querySelectorAll('input').forEach(input => input.value = '');
    }
    updateUrlWithParams();
}

function getHeaders() {
    const headers = {};
    document.querySelectorAll('.header-row').forEach(function(row) {
        const key = row.querySelector('.header-key').value.trim();
        const value = row.querySelector('.header-value').value.trim();
        if (key && value) {
            headers[key] = value;
        }
    });
    return headers;
}

function getRequestData() {
    return {
        url: document.getElementById('test-url').value,
        method: document.getElementById('test-method').value,
        headers: getHeaders(),
        body: document.getElementById('request-body').value,
        auth_type: document.getElementById('auth-type').value || null,
        auth_value: document.getElementById('auth-value').value || null,
    };
}

function formatJson() {
    const textarea = document.getElementById('request-body');
    try {
        const parsed = JSON.parse(textarea.value);
        textarea.value = JSON.stringify(parsed, null, 2);
    } catch (e) {
        alert(requestPanel.dataset.invalidJson);
    }
}

function generateSampleBody() {
    const sample = {};
    serializerFields.forEach(function(field) {
        if (!field.read_only) {
            let value;
            switch (field.type) {
                case 'CharField':
                case 'TextField':
                    value = field.choices ? field.choices[0] : 'string';
                    break;
                case 'IntegerField':
                case 'FloatField':
                case 'DecimalField':
                    value = 0;
                    break;
                case 'BooleanField':
                    value = true;
                    break;
                case 'EmailField':
                    value = 'user@example.com';
                    break;
                case 'URLField':
                    value = 'https://example.com';
                    break;
                case 'DateField':
                    value = new Date().toISOString().split('T')[0];
                    break;
                case 'DateTimeField':
                    value = new Date().toISOString();
                    break;
                case 'UUIDField':
                    value = '00000000-0000-0000-0000-000000000000';
                    break;
                case 'ListField':
                case 'JSONField':
                    value = [];
                    break;
                case 'DictField':
                    value = {};
                    break;
                default:
                    value = null;
            }
            sample[field.name] = value;
        }
    });
    document.getElementById('request-body').value = JSON.stringify(sample, null, 2);
    updateCurlCommand();
}

function generateCurlCommand() {
    const data = getRequestData();
    let parts = ['curl'];

    // Add method
    if (data.method !== 'GET') {
        parts.push(`-X ${data.method}`);
    }

    // Add authentication
    if (data.auth_type === 'session') {
        parts.push('--cookie "sessionid=<your-session-id>"');
        // Also add CSRF token for write operations
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(data.method)) {
            parts.push(`-H "X-CSRFToken: ${csrfToken}"`);
        }
    } else if (data.auth_type === 'session_cookie' && data.auth_value) {
        parts.push(`--cookie "sessionid=${data.auth_value}"`);
        // Also add CSRF token for write operations
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(data.method)) {
            parts.push(`-H "X-CSRFToken: ${csrfToken}"`);
        }
    } else if (data.auth_type && data.auth_value) {
        if (data.auth_type === 'basic') {
            parts.push(`-u "${data.auth_value}"`);
        } else if (data.auth_type === 'bearer') {
            parts.push(`-H "Authorization: Bearer ${data.auth_value}"`);
        } else if (data.auth_type === 'token') {
            parts.push(`-H "Authorization: Token ${data.auth_value}"`);
        }
    }

    // Add headers
    for (const [key, value] of Object.entries(data.headers)) {
        parts.push(`-H "${key}: ${value}"`);
    }

    // Add body
    if (data.body && ['POST', 'PUT', 'PATCH'].includes(data.method)) {
        // Escape single quotes in body
        const escapedBody = data.body.replace(/'/g, "'\\''");
        parts.push(`-d '${escapedBody}'`);
    }

    // Add URL (quoted)
    parts.push(`"${data.url}"`);

    return parts.join(' \\\n  ');
}

function updateCurlCommand() {
    const curl = generateCurlCommand();
    document.getElementById('curl-command').textContent = curl;
}

function copyCurlCommand() {
    const curlText = document.getElementById('curl-command').textContent;
    const btn = document.getElementById('curl-copy-btn');
    const originalLabel = btn.textContent;

    navigator.clipboard.writeText(curlText).then(function() {
        btn.textContent = requestPanel.dataset.copied;
        setTimeout(function() { btn.textContent = originalLabel; }, 1500);
    }).catch(function(err) {
        console.error('Failed to copy:', err);
        btn.textContent = requestPanel.dataset.copyFailed;
        setTimeout(function() { btn.textContent = originalLabel; }, 1500);
    });
}

async function sendRequest() {
    const data = getRequestData();
    const responseRow = document.getElementById('response-row');
    const responseStatus = document.getElementById('response-status');
    const responseTime = document.getElementById('response-time');
    const responseBody = document.getElementById('response-body');
    const responseHeaders = document.getElementById('response-headers');

    // Show loading state
    responseRow.style.display = '';
    responseStatus.textContent = requestPanel.dataset.loading;
    responseStatus.className = 'dcr-badge';
    responseTime.textContent = '';
    responseBody.textContent = '';
    responseHeaders.textContent = '';

    try {
        const response = await fetch(executeRequestUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken,
            },
            body: JSON.stringify(data),
        });

        const result = await response.json();

        if (result.error) {
            responseStatus.textContent = requestPanel.dataset.error;
            responseStatus.className = 'dcr-badge dcr-badge--danger';
            responseBody.textContent = result.error;
            return;
        }

        // Display status
        responseStatus.textContent = `${result.status_code} ${result.status_text}`;
        if (result.status_code >= 200 && result.status_code < 300) {
            responseStatus.className = 'dcr-badge dcr-badge--success';
        } else if (result.status_code >= 400) {
            responseStatus.className = 'dcr-badge dcr-badge--danger';
        } else {
            responseStatus.className = 'dcr-badge dcr-badge--info';
        }

        // Display time
        responseTime.textContent = `${result.elapsed_ms}ms`;

        // Display body
        if (result.is_json) {
            responseBody.textContent = JSON.stringify(result.body, null, 2);
        } else {
            responseBody.textContent = result.body;
        }

        // Display headers
        let headersText = '';
        for (const [key, value] of Object.entries(result.headers)) {
            headersText += `${key}: ${value}\n`;
        }
        responseHeaders.textContent = headersText;

    } catch (e) {
        responseStatus.textContent = requestPanel.dataset.error;
        responseStatus.className = 'dcr-badge dcr-badge--danger';
        responseBody.textContent = e.message || requestPanel.dataset.requestFailed;
    }
}

function showResponseTab(button) {
    document.querySelectorAll('.dcr-tabs__tab[data-response-tab]').forEach(function(t) {
        t.classList.remove('active');
    });
    button.classList.add('active');

    if (button.dataset.responseTab === 'body') {
        document.getElementById('response-body-container').style.display = '';
        document.getElementById('response-headers-container').style.display = 'none';
    } else {
        document.getElementById('response-body-container').style.display = 'none';
        document.getElementById('response-headers-container').style.display = '';
    }
}

const requestActions = {
    'clear-url-param': clearUrlParam,
    'remove-query-param': removeQueryParam,
    'add-query-param': addQueryParam,
    'remove-header': removeHeader,
    'add-header': addHeader,
    'format-json': formatJson,
    'generate-sample-body': generateSampleBody,
    'copy-curl': copyCurlCommand,
    send: sendRequest,
};

requestPanel.addEventListener('click', function(event) {
    const button = event.target.closest('button[data-request-action], button[data-response-tab]');
    if (!button) {
        return;
    }
    if (button.dataset.responseTab) {
        showResponseTab(button);
    } else {
        requestActions[button.dataset.requestAction](button);
    }
});

updateBodyVisibility();
updateCurlCommand();
updateSendButtonState();
