/**
 * Facet Configurator — deterministic option -> image/price module (Module 1).
 * No network calls after initial page load: the full config is inlined into
 * the page via a <script type="application/json"> tag, so a mismatched or
 * broken render is never possible due to a failed fetch.
 */
(function () {
  'use strict';

  function init(root) {
    var configEl = root.querySelector('[data-facet-config]');
    if (!configEl) return;

    var config;
    try {
      config = JSON.parse(configEl.textContent);
    } catch (err) {
      // Malformed config must never surface as a broken page — leave Dawn's
      // native variant picker (already rendered by the section) untouched.
      root.hidden = true;
      return;
    }
    if (!config || !config.enabled) {
      root.hidden = true;
      return;
    }

    var optionsEl = root.querySelector('[data-facet-options]');
    var imageEl = root.querySelector('[data-facet-image]');
    var priceEl = root.querySelector('[data-facet-price]');
    var fallbackNoteEl = root.querySelector('[data-facet-fallback-note]');
    var cartForm = root.querySelector('[data-facet-cart-form]');
    var variantIdInput = root.querySelector('[data-facet-variant-id]');
    var addToCartButton = root.querySelector('[data-facet-add-to-cart]');
    var cartStatusEl = root.querySelector('[data-facet-cart-status]');
    var enquireLinkEl = root.querySelector('[data-facet-enquire-link]');
    var addToCartDefaultText = addToCartButton ? addToCartButton.textContent : '';

    var state = {};
    config.options.forEach(function (option) {
      var defaultValue = option.values.find(function (v) { return v.default; }) || option.values[0];
      state[option.key] = defaultValue.value;
    });

    optionsEl.innerHTML = '';
    config.options.forEach(function (option) {
      optionsEl.appendChild(renderOption(option, state[option.key]));
    });

    optionsEl.addEventListener('click', function (event) {
      var button = event.target.closest('[data-facet-value]');
      if (!button || button.disabled) return;
      var optionKey = button.closest('[data-facet-option]').getAttribute('data-facet-option');
      state[optionKey] = button.getAttribute('data-facet-value');

      var group = button.closest('[data-facet-option]');
      group.querySelectorAll('[data-facet-value]').forEach(function (el) {
        el.setAttribute('aria-pressed', String(el === button));
      });

      render();
    });

    optionsEl.addEventListener('change', function (event) {
      var select = event.target.closest('select[data-facet-option]');
      if (!select) return;
      state[select.getAttribute('data-facet-option')] = select.value;
      render();
    });

    if (cartForm) {
      cartForm.addEventListener('submit', function (event) {
        event.preventDefault();
        addToCart();
      });
    }

    function addToCart() {
      if (!addToCartButton || addToCartButton.disabled) return;
      var variantId = variantIdInput.value;
      if (!variantId) return;

      addToCartButton.disabled = true;
      addToCartButton.textContent = addToCartButton.getAttribute('data-loading-text') || 'Adding…';
      if (cartStatusEl) cartStatusEl.textContent = '';

      fetch(cartForm.getAttribute('action') + '.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ id: variantId, quantity: 1 })
      })
        .then(function (response) {
          if (!response.ok) return response.json().then(function (body) { throw new Error(body.description || 'Add to cart failed'); });
          return response.json();
        })
        .then(function (item) {
          if (cartStatusEl) cartStatusEl.textContent = 'Added to cart.';
          // Dawn's cart-notification/cart-drawer components subscribe to this
          // pub/sub event (assets/global.js) and re-render themselves from the
          // response — using it when present keeps the native drawer/count in
          // sync without this module depending on Dawn's internal DOM shape.
          if (window.publish && window.PUB_SUB_EVENTS && window.PUB_SUB_EVENTS.cartUpdate) {
            window.publish(window.PUB_SUB_EVENTS.cartUpdate, {
              source: 'facet-configurator',
              productVariantId: variantId,
              cartData: item
            });
          } else {
            window.location.href = window.Shopify && window.Shopify.routes && window.Shopify.routes.root
              ? window.Shopify.routes.root + 'cart'
              : '/cart';
          }
        })
        .catch(function (err) {
          if (cartStatusEl) cartStatusEl.textContent = err.message || 'Could not add to cart. Please try again.';
        })
        .finally(function () {
          addToCartButton.disabled = false;
          addToCartButton.textContent = addToCartDefaultText;
        });
    }

    function renderOption(option, selectedValue) {
      var wrapper = document.createElement('div');
      wrapper.className = 'facet-configurator__option facet-configurator__option--' + option.input;
      wrapper.setAttribute('data-facet-option', option.key);

      var label = document.createElement('span');
      label.className = 'facet-configurator__option-label';
      label.textContent = option.label;
      wrapper.appendChild(label);

      if (option.input === 'select') {
        var select = document.createElement('select');
        select.setAttribute('data-facet-option', option.key);
        select.setAttribute('aria-label', option.label);
        option.values.forEach(function (value) {
          var el = document.createElement('option');
          el.value = value.value;
          el.textContent = value.label;
          el.selected = value.value === selectedValue;
          select.appendChild(el);
        });
        wrapper.appendChild(select);
      } else {
        var group = document.createElement('div');
        group.className = 'facet-configurator__value-group';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', option.label);
        option.values.forEach(function (value) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = 'facet-configurator__value facet-configurator__value--' + option.input;
          button.setAttribute('data-facet-value', value.value);
          button.setAttribute('aria-pressed', String(value.value === selectedValue));
          button.title = value.label;
          if (option.input === 'swatch' && value.swatch) {
            button.style.setProperty('--facet-swatch-color', value.swatch);
          } else {
            button.textContent = value.label;
          }
          var srLabel = document.createElement('span');
          srLabel.className = 'visually-hidden';
          srLabel.textContent = value.label;
          button.appendChild(srLabel);
          group.appendChild(button);
        });
        wrapper.appendChild(group);
      }

      return wrapper;
    }

    function findCombination(currentState) {
      var exact = config.combinations.find(function (combo) {
        return Object.keys(combo.match).every(function (key) {
          return combo.match[key] === currentState[key];
        });
      });
      if (exact) return { combination: exact, isFallback: false };

      var fallback = config.fallback || {};
      if (fallback.strategy === 'hide_image' || !config.combinations.length) {
        return { combination: null, isFallback: true };
      }

      var priority = fallback.priority || config.options.map(function (o) { return o.key; });
      var best = null;
      var bestScore = -1;
      config.combinations.forEach(function (combo) {
        var score = 0;
        priority.forEach(function (key, index) {
          if (combo.match[key] === currentState[key]) {
            score += priority.length - index;
          }
        });
        if (score > bestScore) {
          bestScore = score;
          best = combo;
        }
      });
      return { combination: best, isFallback: true };
    }

    function computePrice(currentState, combination, isFallback) {
      // A fallback combination is a stand-in IMAGE for an uncatalogued
      // selection, not a stand-in price — always price from the additive
      // formula in that case, never the substitute's price_override.
      if (!isFallback && combination && typeof combination.price_override === 'number') {
        return combination.price_override;
      }
      var total = config.base_price || 0;
      config.options.forEach(function (option) {
        var selected = option.values.find(function (v) { return v.value === currentState[option.key]; });
        if (selected) total += selected.price_modifier || 0;
      });
      return total;
    }

    function formatMoney(cents) {
      // Uses Shopify.currency when available (set globally by the theme);
      // falls back to a plain decimal so the price never renders blank.
      var amount = (cents / 100).toFixed(2);
      if (window.Shopify && window.Shopify.formatMoney) {
        try {
          return window.Shopify.formatMoney(cents, window.theme && window.theme.moneyFormat);
        } catch (err) {
          return amount;
        }
      }
      return amount;
    }

    function preloadAndSwap(src, alt) {
      if (!src || imageEl.getAttribute('data-current-src') === src) return;
      var preloader = new Image();
      preloader.onload = function () {
        imageEl.src = src;
        imageEl.alt = alt;
        imageEl.setAttribute('data-current-src', src);
      };
      // Deliberately no onerror fallback to a placeholder graphic: a missing
      // asset must fail loudly in QA, never silently show the wrong piece.
      preloader.src = src;
    }

    function render() {
      var result = findCombination(state);
      var combination = result.combination;

      if (combination) {
        preloadAndSwap(combination.image, root.getAttribute('data-product-title') || document.title);
        if (combination.available === false) {
          fallbackNoteEl.hidden = false;
          fallbackNoteEl.textContent =
            config.strings && config.strings.unavailable ||
            'This combination is temporarily unavailable.';
        } else if (result.isFallback && config.fallback && config.fallback.note) {
          fallbackNoteEl.hidden = false;
          fallbackNoteEl.textContent = config.fallback.note;
        } else {
          fallbackNoteEl.hidden = true;
          fallbackNoteEl.textContent = '';
        }
      }

      var price = computePrice(state, combination, result.isFallback);
      priceEl.textContent = formatMoney(price);

      // A fallback (mismatched) combination is never purchasable at its own
      // variant_id — that would charge for a different spec than selected.
      var purchasable = !!(combination && !result.isFallback && combination.available !== false && combination.variant_id);
      var awaitingVariant = !!(combination && !result.isFallback && combination.available !== false && !combination.variant_id);
      if (variantIdInput) variantIdInput.value = purchasable ? combination.variant_id : '';
      if (addToCartButton) {
        addToCartButton.disabled = !purchasable;
        addToCartButton.hidden = awaitingVariant;
      }
      if (enquireLinkEl) enquireLinkEl.hidden = !awaitingVariant;
      if (cartStatusEl && purchasable) cartStatusEl.textContent = '';

      var detail = {
        productId: root.getAttribute('data-product-id'),
        state: Object.assign({}, state),
        combination: combination,
        isFallback: result.isFallback,
        priceCents: price
      };
      // Exposed directly on the element (not just via the event below) so a
      // consumer like tryon.js can read the current selection on demand —
      // e.g. at modal-open time — without a listener-registration-order race
      // against this module's own initial render().
      root.facetSelection = detail;
      root.dispatchEvent(new CustomEvent('facet:configuration-changed', { bubbles: true, detail: detail }));
    }

    render();
  }

  function initAll() {
    document.querySelectorAll('[data-facet-configurator]').forEach(init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
