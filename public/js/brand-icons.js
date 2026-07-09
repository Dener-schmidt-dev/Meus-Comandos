(function() {
  'use strict';

  /**
   * Ícones oficiais de marcas (paths de Simple Icons / logotipos oficiais).
   * Uso: BrandIcons.icon('aws', 18, '#FF9900')
   */
  var BRANDS = {
    aws: {
      viewBox: '0 118 304 68',
      paths: [
        {
          d: 'M273.5,143.7c-32.9,24.3-80.7,37.2-121.8,37.2c-57.6,0-109.5-21.3-148.7-56.7c-3.1-2.8-0.3-6.6,3.4-4.4c42.4,24.6,94.7,39.5,148.8,39.5c36.5,0,76.6-7.6,113.5-23.2C274.2,133.6,278.9,139.7,273.5,143.7z',
          fill: '#FF9900'
        },
        {
          d: 'M287.2,128.1c-4.2-5.4-27.8-2.6-38.5-1.3c-3.2,0.4-3.7-2.4-0.8-4.5c18.8-13.2,49.7-9.4,53.3-5c3.6,4.5-1,35.4-18.6,50.2c-2.7,2.3-5.3,1.1-4.1-1.9C282.5,155.7,291.4,133.4,287.2,128.1z',
          fill: '#FF9900'
        }
      ]
    },
    github: {
      viewBox: '0 0 24 24',
      paths: [{
        d: 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
        fill: 'currentColor'
      }]
    },
    vpn: {
      viewBox: '0 0 24 24',
      paths: [{
        d: 'M12 .357C5.385.357 0 5.69 0 12.254c0 4.36 2.358 8.153 5.896 10.204l.77-5.076a7.046 7.046 0 01-1.846-4.719c0-3.897 3.18-7.076 7.13-7.076 3.948 0 7.126 3.18 7.126 7.076 0 1.847-.717 3.488-1.846 4.77L18 22.51c3.59-2.05 6-5.899 6-10.258C24 5.69 18.615.357 12 .357zm-.05 8.157a3.786 3.786 0 00-3.796 3.795 3.738 3.738 0 002.461 3.54L9.13 23.643h5.64l-1.435-7.795c1.385-.564 2.41-1.898 2.41-3.54a3.786 3.786 0 00-3.795-3.794z',
        fill: '#EA7E20'
      }]
    },
    esaas: {
      viewBox: '0 0 32 32',
      paths: [
        { d: 'M9.5 5.5 24.5 5.5 23.2 9.5 8.2 9.5Z', fill: '#1f2937' },
        { d: 'M6.5 12 22.5 12 21.2 16 5.2 16Z', fill: '#2563eb' },
        { d: 'M3.5 18.5 19.5 18.5 18.2 22.5 2.2 22.5Z', fill: '#06b6d4' }
      ]
    }
  };

  function isBrand(name) {
    return !!BRANDS[name];
  }

  function icon(name, size, color) {
    size = size || 20;
    var brand = BRANDS[name];
    if (!brand) return '';

    if (brand.image) {
      return '<img class="mc-brand-icon" src="' + brand.image + '" width="' + size + '" height="' + size + '" alt="' + name + '" loading="lazy">';
    }

    var paths = brand.paths.map(function(p) {
      var fill = color || p.fill || 'currentColor';
      return '<path d="' + p.d + '" fill="' + fill + '"/>';
    }).join('');

    var style = (!color && fillUsesCurrent(brand)) ? ' style="color:currentColor"' : (color ? ' style="color:' + color + '"' : '');

    return '<svg class="mc-brand-icon"' + style + ' width="' + size + '" height="' + size + '" viewBox="' + brand.viewBox + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + paths + '</svg>';
  }

  function fillUsesCurrent(brand) {
    return brand.paths.some(function(p) { return p.fill === 'currentColor'; });
  }

  window.BrandIcons = {
    isBrand: isBrand,
    icon: icon,
    names: Object.keys(BRANDS)
  };
})();
