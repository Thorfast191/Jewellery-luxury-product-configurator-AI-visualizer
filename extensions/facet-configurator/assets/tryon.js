/**
 * Facet Try-On (Module 2).
 *
 * Deliberately isolated from configurator.js: this file is only requested
 * when product.metafields.facet.tryon.enabled is true, and its result is
 * only ever rendered inside its own modal — never into [data-facet-image].
 * A bad AI composite can therefore never be mistaken for the actual product
 * photography.
 *
 * Reads the customer's current metal/carat/cut choice from
 * root.facetSelection (set by configurator.js on every render) rather than
 * only listening for facet:configuration-changed, so there's no dependency
 * on the two scripts' listener-registration order.
 */
(function () {
  'use strict';

  var PHOTO_GUIDANCE = {
    hand: 'Photograph your hand flat, palm down, in natural light — the ring goes on the finger you’d wear it on.',
    ear: 'Photograph your ear from the side, hair pulled back, in natural light.',
    neck: 'Photograph your neckline facing forward, in natural light.',
    wrist: 'Photograph your wrist flat, in natural light.'
  };

  var MAX_DIMENSION = 1600;
  var JPEG_QUALITY = 0.85;
  var MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

  function init(root) {
    var trigger = root.querySelector('[data-facet-tryon-trigger]');
    var tryonConfigEl = root.querySelector('[data-facet-tryon-config]');
    if (!trigger || !tryonConfigEl) return;

    var tryonConfig;
    try {
      tryonConfig = JSON.parse(tryonConfigEl.textContent);
    } catch (err) {
      trigger.hidden = true;
      return;
    }
    if (!tryonConfig.enabled) {
      trigger.hidden = true;
      return;
    }

    var endpoint = tryonConfig.compositing_endpoint || '/apps/facet/tryon';
    var modal = null;

    trigger.addEventListener('click', function () {
      openModal();
    });

    function openModal() {
      if (modal) return;
      modal = buildModal();
      document.body.appendChild(modal.overlay);
      modal.dropzoneInput.focus();
    }

    function closeModal() {
      if (!modal) return;
      modal.destroy();
      modal.overlay.remove();
      modal = null;
    }

    function buildModal() {
      var overlay = document.createElement('div');
      overlay.className = 'facet-configurator__tryon-modal';
      overlay.setAttribute('role', 'presentation');

      var dialog = document.createElement('div');
      dialog.className = 'facet-configurator__tryon-dialog';
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-label', 'Try it on');

      var closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'facet-configurator__tryon-close';
      closeButton.setAttribute('aria-label', 'Close');
      closeButton.textContent = '×';
      closeButton.addEventListener('click', closeModal);

      var title = document.createElement('h2');
      title.className = 'facet-configurator__tryon-title';
      title.textContent = 'Try it on';

      var hint = document.createElement('p');
      hint.className = 'facet-configurator__tryon-hint';
      hint.textContent = PHOTO_GUIDANCE[tryonConfig.photo_type] || 'Upload a clear, well-lit photo.';

      var fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.hidden = true;

      var dropzone = document.createElement('div');
      dropzone.className = 'facet-configurator__tryon-dropzone';
      dropzone.tabIndex = 0;
      dropzone.textContent = 'Click to choose a photo, or drag one here';
      dropzone.addEventListener('click', function () { fileInput.click(); });
      dropzone.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fileInput.click(); }
      });
      dropzone.addEventListener('dragover', function (event) { event.preventDefault(); });
      dropzone.addEventListener('drop', function (event) {
        event.preventDefault();
        var file = event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) handleFile(file);
      });

      var preview = document.createElement('img');
      preview.className = 'facet-configurator__tryon-preview';
      preview.hidden = true;
      preview.alt = 'Your photo';

      var errorEl = document.createElement('p');
      errorEl.className = 'facet-configurator__tryon-error';
      errorEl.hidden = true;

      var generateButton = document.createElement('button');
      generateButton.type = 'button';
      generateButton.className = 'button button--primary';
      generateButton.textContent = 'Generate preview';
      generateButton.disabled = true;

      var retakeButton = document.createElement('button');
      retakeButton.type = 'button';
      retakeButton.className = 'button button--secondary';
      retakeButton.textContent = 'Choose a different photo';
      retakeButton.hidden = true;
      retakeButton.addEventListener('click', reset);

      var actions = document.createElement('div');
      actions.className = 'facet-configurator__tryon-actions';
      actions.appendChild(generateButton);
      actions.appendChild(retakeButton);

      var disclosure = document.createElement('p');
      disclosure.className = 'facet-configurator__tryon-disclosure';
      disclosure.textContent = 'AI-generated preview for illustration only — the finished piece is the one shown in the product photography above.';

      dialog.appendChild(closeButton);
      dialog.appendChild(title);
      dialog.appendChild(hint);
      dialog.appendChild(fileInput);
      dialog.appendChild(dropzone);
      dialog.appendChild(preview);
      dialog.appendChild(errorEl);
      dialog.appendChild(actions);
      dialog.appendChild(disclosure);
      overlay.appendChild(dialog);

      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) closeModal();
      });
      document.addEventListener('keydown', onKeydown);

      var currentDataUrl = null;

      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (file) handleFile(file);
      });

      function handleFile(file) {
        errorEl.hidden = true;
        if (!file.type || file.type.indexOf('image/') !== 0) {
          showError('Please choose an image file.');
          return;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          showError('That photo is too large — please choose one under 8MB.');
          return;
        }
        resizeImage(file, function (dataUrl) {
          currentDataUrl = dataUrl;
          preview.src = dataUrl;
          preview.hidden = false;
          dropzone.hidden = true;
          generateButton.disabled = false;
          retakeButton.hidden = false;
        }, function () {
          showError('Could not read that photo — please try another.');
        });
      }

      function reset() {
        currentDataUrl = null;
        preview.hidden = true;
        preview.src = '';
        dropzone.hidden = false;
        retakeButton.hidden = true;
        generateButton.disabled = true;
        generateButton.textContent = 'Generate preview';
        fileInput.value = '';
        errorEl.hidden = true;
      }

      generateButton.addEventListener('click', function () {
        if (!currentDataUrl || generateButton.disabled) return;
        submit(currentDataUrl);
      });

      function submit(dataUrl) {
        generateButton.disabled = true;
        retakeButton.disabled = true;
        generateButton.innerHTML = '<span class="facet-configurator__tryon-spinner"></span>Generating…';
        errorEl.hidden = true;

        var selection = root.facetSelection || {};
        var body = {
          productId: root.getAttribute('data-product-id'),
          selection: selection.state || {},
          photoType: tryonConfig.photo_type,
          anchorHint: tryonConfig.anchor_hint || '',
          photo: { dataUrl: dataUrl }
        };

        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(body)
        })
          .then(function (response) {
            return response.json().then(function (json) {
              if (!response.ok || !json.ok) throw new Error((json && json.error) || 'The preview service is unavailable right now.');
              return json;
            });
          })
          .then(function (json) {
            preview.src = json.image;
            preview.hidden = false;
            dropzone.hidden = true;
            generateButton.textContent = 'Generate preview';
            generateButton.disabled = true;
            retakeButton.disabled = false;
            retakeButton.hidden = false;
            retakeButton.textContent = 'Try another photo';
          })
          .catch(function (err) {
            showError(err.message);
            generateButton.disabled = false;
            retakeButton.disabled = false;
            generateButton.textContent = 'Generate preview';
          });
      }

      function showError(message) {
        errorEl.hidden = false;
        errorEl.textContent = message;
      }

      function onKeydown(event) {
        if (event.key === 'Escape') closeModal();
      }

      return {
        overlay: overlay,
        dropzoneInput: dropzone,
        destroy: function () { document.removeEventListener('keydown', onKeydown); }
      };
    }
  }

  function initAll() {
    document.querySelectorAll('[data-facet-configurator]').forEach(init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  function resizeImage(file, onDone, onError) {
    var reader = new FileReader();
    reader.onerror = onError;
    reader.onload = function () {
      var img = new Image();
      img.onerror = onError;
      img.onload = function () {
        var scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDone(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }
})();
