(function () {
  'use strict';

  // На хостинге API живёт на том же домене, что и страницы, поэтому путь относительный.
  // При открытии файлов напрямую (file://) — обращаемся к локальному Flask.
  const API_BASE = location.protocol === 'file:' ? 'http://127.0.0.1:5000' : '';

  // Общий вызов API: всегда отдаёт JSON и превращает ошибку сервера в
  // исключение с человеческим текстом, чтобы обработчики не дублировали разбор.
  async function apiRequest(path, options) {
    const response = await fetch(`${API_BASE}${path}`, options);
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }
    if (!response.ok) {
      const message = (payload && payload.error) || `Request failed (${response.status})`;
      const failure = new Error(message);
      failure.status = response.status;
      throw failure;
    }
    return payload;
  }
  const fetchFlightsFromApi = () => apiRequest('/api/flights');

  const routes = {
    home: 'enair-homepage.html', destinations: 'enair-destinations.html', booking: 'enair-booking.html',
    search: 'booking-search.html', fare: 'booking-select-fare.html', passengers: 'booking-passengers.html',
    seats: 'booking-seats.html', payment: 'booking-payment.html', confirmation: 'booking-confirmation.html',
    signin: 'enair-signin.html', signup: 'enair-signup.html', profile: 'enair-profile.html', help: 'enair-help.html',
    fleet: 'enair-fleet-experience.html', loyalty: 'enair-loyalty.html',
    about: 'enair-about-contact.html', enrollment: 'enair-rewards-enrollment.html',
    personas: 'nair-high-user-personas.html', experiences: 'enair-experiences.html',
    mobileHome: 'mobile-homepage.html',
    mobileBooking: 'mobile-booking.html', curatedIceland: 'curated-iceland.html',
    curatedAsia: 'curated-vietnam-bali.html', curatedGreece: 'curated-greece.html',
    fleetA350: 'fleet-a350.html', fleet787: 'fleet-787.html', fleetA380: 'fleet-a380.html'
  };

  const airports = [
    ['JFK', 'New York, USA'], ['LHR', 'London, UK'], ['CDG', 'Paris, France'], ['FCO', 'Rome, Italy'],
    ['NRT', 'Tokyo, Japan'], ['KIX', 'Kyoto, Japan'], ['KEF', 'Reykjavik, Iceland'], ['HAN', 'Hanoi, Vietnam'],
    ['ATH', 'Athens, Greece'], ['SIN', 'Singapore'], ['SYD', 'Sydney, Australia'],
    ['BCN', 'Barcelona, Spain'], ['RIO', 'Rio de Janeiro, Brazil'], ['AKL', 'Auckland, New Zealand'],
    ['DXB', 'Dubai, UAE'], ['DOH', 'Doha, Qatar'], ['GRU', 'Sao Paulo, Brazil'], ['DPS', 'Bali, Indonesia'],
    ['ALA', 'Almaty, Kazakhstan'], ['SVO', 'Moscow, Russia']
  ];
  const mapLocations = {
    'New York': {code:'JFK', name:'New York, USA', lat:40.6413, lon:-73.7781},
    London: {code:'LHR', name:'London, UK', lat:51.47, lon:-0.4543},
    Dubai: {code:'DXB', name:'Dubai, UAE', lat:25.2532, lon:55.3657},
    Tokyo: {code:'NRT', name:'Tokyo, Japan', lat:35.772, lon:140.3929},
    Sydney: {code:'SYD', name:'Sydney, Australia', lat:-33.9399, lon:151.1753},
    'Sao Paulo': {code:'GRU', name:'Sao Paulo, Brazil', lat:-23.4356, lon:-46.4731},
    Rome: {code:'FCO', name:'Rome, Italy', lat:41.8003, lon:12.2389},
    Kyoto: {code:'KIX', name:'Kyoto, Japan', lat:34.4347, lon:135.244},
    Barcelona: {code:'BCN', name:'Barcelona, Spain', lat:41.2974, lon:2.0833},
    Singapore: {code:'SIN', name:'Singapore', lat:1.3644, lon:103.9915},
    'Rio de Janeiro': {code:'GIG', name:'Rio de Janeiro, Brazil', lat:-22.9105, lon:-43.1631},
    Auckland: {code:'AKL', name:'Auckland, New Zealand', lat:-37.0082, lon:174.785},
    Reykjavik: {code:'KEF', name:'Reykjavik, Iceland', lat:63.985, lon:-22.6056},
    Hanoi: {code:'HAN', name:'Hanoi, Vietnam', lat:21.2187, lon:105.8042},
    Bali: {code:'DPS', name:'Bali, Indonesia', lat:-8.7482, lon:115.1672},
    Athens: {code:'ATH', name:'Athens, Greece', lat:37.9364, lon:23.9445},
    Almaty: {code:'ALA', name:'Almaty, Kazakhstan', lat:43.3521, lon:77.0405},
    Moscow: {code:'SVO', name:'Moscow, Russia', lat:55.9726, lon:37.4146}
  };
  // --- Своя векторная карта ------------------------------------------------
  // Раньше карта собиралась на Leaflet: библиотека с CDN плюс тайлы
  // OpenStreetMap. На школьной сети это работало через раз — блок оставался
  // пустым, пока не откроешь другую страницу и не вернёшься (второй раз
  // соединение уже тёплое). Теперь карта целиком своя: SVG собирается прямо
  // в браузере из контуров мира Natural Earth (упрощённые, 110m), маркеры и
  // дуги рисуются кодом. Ни библиотек, ни CDN, ни тайлов — ни одного внешнего
  // запроса, поэтому карта появляется сразу и одинаково в любом браузере.
  const MAP_W = 1000;
  const MAP_H = 500;
  const MAP_MIN_ZOOM = 1;
  const MAP_MAX_ZOOM = 5;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Контуры суши в проекции 1000x500: x = (долгота + 180) / 360, y = (90 - широта) / 180.
  const WORLD_OUTLINE = "M311.8 399.6L319.3 401.9L318.1 403.3L314.0 402.5L310.7 404.5L307.7 404.2L299.3 401.4L292.6 396.8L302.5 400.2L307.4 395.9L309.3 396.2L311.8 399.6ZM337.4 391.9L339.6 393.2L338.8 394.2L331.4 395.3L330.0 394.0L337.4 391.9ZM695.2 388.1L691.0 388.3L691.5 385.1L695.9 386.3L695.2 388.1ZM903.9 363.3L911.9 363.5L910.9 370.0L909.9 369.3L908.0 371.2L905.7 371.0L902.0 364.3L902.1 363.1L903.9 363.3ZM980.6 363.7L984.0 364.9L979.8 370.5L980.8 371.8L976.3 372.9L973.9 377.5L970.4 379.6L963.0 378.4L964.0 375.3L973.7 369.5L978.0 363.8L980.0 362.5L980.6 363.7ZM985.0 350.4L987.0 353.4L987.1 351.5L991.0 355.2L995.9 354.7L994.4 358.8L992.2 358.7L988.9 364.7L986.8 365.8L985.1 364.7L986.7 362.4L985.8 360.9L982.8 359.7L984.9 357.8L985.3 353.8L979.5 345.9L984.2 348.0L985.0 350.4ZM964.2 311.6L963.2 312.2L959.7 310.2L955.6 305.8L964.2 311.6ZM995.5 298.2L996.0 300.4L992.7 300.5L993.5 298.3L995.5 298.2ZM998.2 296.7L996.5 297.3L996.1 296.2L1000.0 294.6L998.2 296.7ZM964.2 291.5L964.6 293.7L963.3 293.5L962.9 290.6L964.2 291.5ZM639.0 287.7L639.9 293.6L638.0 293.6L638.3 296.9L630.8 319.3L626.1 321.1L622.3 319.4L620.2 311.3L623.3 305.8L622.1 298.4L623.5 295.0L628.6 293.8L632.5 290.5L633.0 288.0L634.1 288.3L636.7 283.4L639.0 287.7ZM898.8 288.2L899.8 290.4L901.6 289.4L903.8 291.6L906.6 302.7L913.5 306.6L915.8 312.1L918.7 312.2L919.2 315.2L925.4 322.4L926.6 328.1L924.7 337.9L917.6 349.1L916.7 354.0L912.0 355.0L906.4 358.4L902.4 356.7L902.9 355.3L898.9 357.8L890.7 355.6L887.7 350.4L883.7 348.9L883.9 345.5L880.1 347.9L883.0 343.4L882.8 341.4L877.7 346.9L875.6 345.8L873.0 340.6L864.8 337.5L850.4 339.5L845.1 341.6L843.5 344.1L833.0 344.4L827.8 347.4L824.0 347.3L819.5 345.0L821.4 342.4L821.4 337.8L814.8 322.5L816.1 323.7L815.1 321.2L817.3 323.1L815.0 317.7L817.1 310.4L817.3 312.5L824.2 307.5L835.7 304.7L839.6 300.5L841.7 295.6L842.9 298.0L844.1 297.4L843.1 296.1L843.9 294.8L845.2 295.4L845.5 293.2L849.1 289.5L853.0 288.4L856.6 291.3L860.1 291.6L859.5 290.1L862.8 284.8L868.3 283.7L868.2 282.2L866.2 281.3L867.7 280.9L875.8 284.0L879.1 282.9L880.4 284.3L877.7 287.0L876.4 291.7L889.5 299.2L892.4 295.5L893.6 284.5L895.9 279.6L898.8 288.2ZM950.3 279.1L951.1 280.1L949.2 280.1L948.1 278.3L950.3 279.1ZM835.3 278.4L830.5 276.5L833.1 276.0L835.3 278.4ZM946.8 277.4L944.0 277.2L943.6 275.7L946.8 277.4ZM845.7 278.2L842.9 278.4L847.5 274.0L853.7 273.3L845.7 278.2ZM827.5 272.5L830.9 274.2L824.3 275.1L827.5 272.5ZM841.4 272.5L841.0 274.0L833.1 274.5L835.3 272.9L837.1 273.7L841.4 272.5ZM801.7 268.8L807.1 269.1L807.7 268.0L821.4 273.3L818.2 274.3L792.7 269.0L794.6 266.4L798.0 266.5L801.7 268.8ZM874.2 267.3L872.8 269.2L873.6 265.1L874.2 267.3ZM933.0 268.9L931.0 268.2L929.2 264.3L933.0 268.9ZM922.2 265.2L917.3 267.5L912.0 266.0L916.2 265.3L917.1 263.9L917.3 265.4L918.9 265.2L921.2 263.2L920.9 261.6L923.2 262.0L922.2 265.2ZM853.5 259.6L852.4 260.5L850.0 258.8L853.5 259.6ZM862.4 258.6L863.4 260.7L855.3 259.4L855.9 257.9L862.4 258.6ZM925.4 262.5L924.5 263.2L923.4 260.5L918.5 257.6L922.9 259.0L925.4 262.5ZM872.6 253.2L873.4 257.7L876.3 259.4L878.6 256.4L884.2 254.7L901.6 260.7L905.5 265.2L910.1 266.9L910.8 268.4L908.3 268.7L908.9 270.5L918.6 279.4L910.9 278.1L905.7 272.4L902.1 271.2L898.0 272.9L898.4 275.0L896.2 275.9L891.8 275.3L886.5 272.5L882.3 273.4L885.2 270.3L883.1 265.0L871.3 259.8L869.4 261.4L866.6 257.8L871.4 256.2L867.3 256.1L862.6 252.6L867.7 251.0L872.6 253.2ZM847.9 246.1L843.6 249.3L833.8 249.3L833.4 251.4L835.9 253.9L842.6 251.7L842.4 253.0L837.5 255.3L842.1 264.8L840.6 265.7L839.5 264.7L840.9 262.4L837.5 262.7L836.0 257.3L834.2 258.1L834.5 265.4L831.6 264.9L831.9 259.7L829.9 257.8L833.4 248.4L835.8 246.4L841.5 247.6L847.9 246.1ZM857.5 246.9L857.3 249.3L855.9 249.0L855.8 252.5L853.9 247.2L855.4 244.0L857.5 246.9ZM793.9 266.3L790.9 266.3L785.0 261.7L775.7 249.5L773.9 244.9L764.7 234.8L770.8 235.4L779.6 244.2L782.4 244.2L788.4 249.7L787.3 252.0L789.9 253.0L791.4 256.5L794.7 258.5L793.9 266.3ZM827.4 244.9L830.5 247.5L827.3 247.8L826.4 252.2L823.8 254.1L822.6 261.1L822.2 260.2L819.1 261.4L814.6 258.7L811.3 259.7L810.3 258.3L806.2 258.2L805.8 254.4L803.0 251.3L803.0 246.3L804.6 244.4L808.8 244.9L809.4 242.5L813.9 241.4L824.2 230.8L831.1 235.0L825.9 241.0L827.9 243.6L827.4 244.9ZM851.0 226.6L851.5 230.0L850.5 232.6L849.5 229.7L848.2 231.1L848.3 234.5L845.1 232.9L845.1 229.6L843.4 228.2L839.1 230.8L838.7 230.0L839.8 227.7L843.0 225.9L844.0 227.1L848.5 225.0L848.4 222.9L850.6 224.2L851.0 226.6ZM725.6 232.8L723.2 233.4L721.9 231.2L722.6 222.7L727.2 229.1L725.6 232.8ZM330.7 221.9L327.9 222.0L330.3 219.8L330.7 221.9ZM844.4 221.4L841.7 224.9L839.9 223.0L841.5 219.8L843.1 219.6L842.6 221.5L844.7 218.8L844.4 221.4ZM829.2 224.1L825.5 226.8L832.0 218.4L832.5 220.7L829.2 224.1ZM838.6 217.0L842.0 217.8L838.9 221.0L838.6 217.0ZM848.6 216.2L849.4 219.3L847.3 218.6L848.0 221.2L846.7 221.8L845.3 218.1L846.9 218.3L846.9 217.2L845.2 215.1L848.6 216.2ZM837.6 213.7L836.8 216.1L834.2 212.6L837.6 213.7ZM837.0 198.6L839.6 198.7L840.3 202.5L838.0 205.7L838.1 210.2L844.3 211.7L844.7 215.2L841.5 212.4L840.8 213.4L839.0 211.7L835.1 211.5L836.1 209.7L833.5 208.4L833.0 204.5L834.1 205.5L835.3 198.6L837.0 198.6ZM317.8 199.4L313.4 200.1L313.2 199.0L317.8 199.4ZM286.4 200.4L282.4 199.4L286.4 198.9L288.3 200.3L286.4 200.4ZM298.4 194.8L305.7 195.4L310.2 198.3L309.2 199.4L303.7 198.8L301.7 201.1L299.0 199.4L293.2 199.0L299.1 198.1L296.1 195.4L298.4 194.8ZM806.5 198.1L804.1 199.5L801.8 198.6L801.7 196.2L807.7 194.2L808.4 195.3L806.5 198.1ZM67.9 197.0L66.8 197.1L67.1 193.7L70.0 195.8L67.9 197.0ZM278.7 186.8L293.9 193.7L284.0 194.8L285.9 193.3L283.0 192.4L281.3 190.0L271.8 187.8L272.8 187.1L264.0 189.2L271.5 185.6L278.7 186.8ZM284.6 184.0L282.2 181.7L282.8 180.0L284.6 184.0ZM836.6 186.7L835.4 189.0L833.6 184.6L837.5 179.7L838.8 180.6L836.6 186.7ZM286.1 176.1L285.6 178.1L283.9 174.9L286.1 176.1ZM874.0 155.1L872.8 157.8L871.6 156.9L869.5 159.2L867.7 158.4L869.2 155.4L874.0 155.1ZM596.0 150.9L591.6 154.0L589.6 152.5L596.0 150.9ZM565.8 150.8L573.0 151.9L568.7 153.0L565.3 152.0L565.8 150.8ZM543.1 143.8L541.9 148.3L534.5 145.5L534.9 144.1L543.1 143.8ZM525.6 135.5L527.2 137.5L526.9 141.2L524.5 141.9L522.7 136.2L525.6 135.5ZM891.6 146.8L889.6 152.4L881.2 153.9L877.2 157.0L875.3 156.0L875.2 153.9L863.9 155.9L866.7 157.9L864.8 162.6L863.0 163.8L861.7 162.7L862.4 160.2L859.5 157.5L868.4 151.6L876.9 151.3L879.8 146.4L881.6 147.7L887.3 143.8L889.0 140.4L888.6 137.3L889.7 135.6L892.7 135.1L894.1 141.2L891.6 144.0L891.6 146.8ZM526.6 132.9L525.6 135.1L523.7 132.6L526.1 130.5L526.6 132.9ZM899.8 127.3L903.7 126.7L904.3 129.8L900.2 130.6L897.7 133.3L893.4 131.4L891.9 134.5L888.8 134.5L888.4 131.8L889.8 129.6L892.7 129.5L894.4 123.5L899.8 127.3ZM323.2 120.7L327.7 121.0L325.3 122.3L321.1 120.2L322.2 119.3L323.2 120.7ZM156.9 115.2L151.0 114.4L144.3 111.1L143.4 109.0L150.7 110.3L156.9 115.2ZM344.1 109.2L342.2 111.6L344.0 110.7L345.9 111.3L344.9 112.3L351.5 113.2L350.6 115.2L352.5 114.8L353.8 118.0L352.6 120.4L349.5 120.0L349.3 117.4L346.1 119.8L344.5 119.7L346.4 118.4L343.7 117.7L335.4 117.8L336.7 116.0L335.5 115.2L340.7 109.1L346.1 106.7L344.1 109.2ZM131.4 99.9L134.0 99.7L133.2 102.8L135.6 105.1L130.4 101.6L130.1 99.5L131.4 99.9ZM899.0 109.0L901.8 114.0L897.7 113.0L896.0 117.1L898.7 119.9L898.6 121.8L896.5 120.2L894.7 122.3L894.9 108.5L893.3 105.7L893.6 101.9L896.1 100.7L895.0 99.4L896.3 99.0L899.0 109.0ZM481.1 104.8L476.2 106.5L472.3 106.1L474.5 103.2L473.1 100.3L481.3 96.7L484.3 98.5L481.1 104.8ZM535.3 95.5L533.6 97.8L530.3 95.1L534.4 94.1L535.3 95.5ZM75.0 91.3L72.2 92.4L70.4 90.4L74.4 89.0L77.4 90.0L75.0 91.3ZM491.7 87.1L488.7 90.1L494.6 89.8L491.3 94.5L494.2 94.7L501.3 103.0L504.7 103.5L502.9 106.1L504.0 107.5L501.5 109.0L491.8 109.2L485.4 111.2L484.0 110.7L490.5 107.1L485.4 105.6L488.3 104.7L486.7 103.2L487.3 101.4L491.4 101.7L491.8 100.0L486.5 97.8L486.0 95.0L484.5 96.4L482.9 92.3L486.1 87.1L491.7 87.1ZM40.1 83.6L34.8 82.7L39.8 82.5L40.1 83.6ZM279.8 77.3L278.7 78.8L276.8 77.7L279.8 77.3ZM272.5 75.8L269.3 77.3L266.7 76.5L268.7 75.2L272.5 75.8ZM23.0 72.8L31.4 74.2L29.1 75.1L23.5 74.1L23.0 72.8ZM263.4 67.6L264.0 68.8L277.5 73.0L275.0 73.9L269.1 71.9L262.4 74.9L261.5 73.2L257.7 73.5L260.1 72.1L261.4 67.4L263.4 67.6ZM459.7 65.4L459.1 67.2L462.2 69.1L458.6 71.2L448.2 73.6L436.8 72.3L439.5 71.1L433.5 69.7L438.3 68.4L432.4 67.7L434.3 65.9L438.5 65.5L442.8 67.4L447.1 65.9L450.6 66.7L459.7 65.4ZM289.3 63.5L286.1 63.6L285.5 62.3L286.6 60.7L291.3 61.1L289.3 63.5ZM13.8 65.0L15.7 65.7L15.1 63.7L22.6 64.1L28.1 66.7L20.7 68.2L19.6 71.5L11.2 69.7L10.5 68.5L4.6 68.4L3.0 67.4L3.6 66.4L0.3 67.0L1.6 68.3L0.0 69.5L0.0 58.4L14.1 63.3L13.8 65.0ZM234.3 58.0L232.6 59.0L222.8 57.2L227.2 55.2L234.3 58.0ZM1000.0 53.2L996.5 52.5L1000.0 51.3L1000.0 53.2ZM3.6 53.1L0.0 53.2L0.0 51.3L6.7 52.0L3.6 53.1ZM248.5 57.0L248.5 59.8L252.2 57.6L255.5 59.4L254.7 61.5L257.4 63.3L262.3 58.9L262.4 55.9L270.5 56.5L274.2 57.9L274.4 59.3L272.3 60.7L274.3 62.2L273.9 63.6L268.5 65.5L261.8 65.1L257.4 70.1L254.2 71.9L250.2 72.1L248.0 73.3L247.9 75.1L241.2 77.7L238.2 80.8L237.0 86.3L241.1 86.7L243.6 91.4L247.5 90.9L263.9 96.4L271.5 96.8L271.9 102.0L278.0 107.8L280.2 106.9L281.7 104.0L280.2 99.6L278.3 98.1L282.7 96.8L287.4 93.0L285.3 88.7L281.9 86.7L285.2 83.7L283.0 76.9L294.9 76.5L301.7 80.2L306.7 80.4L307.5 86.2L312.1 88.3L316.1 86.8L320.6 82.4L329.5 91.8L328.3 93.5L340.7 98.3L341.8 100.6L345.1 102.0L345.3 105.1L333.2 110.4L315.6 110.5L302.5 119.9L309.3 115.8L319.3 113.2L321.7 114.6L319.1 116.5L320.9 121.6L324.5 122.9L329.1 122.5L331.9 119.4L332.1 121.4L333.9 122.4L318.4 129.0L316.3 128.8L316.2 126.5L321.0 124.2L313.5 124.6L314.0 125.5L305.2 128.7L303.6 130.5L303.3 132.4L305.7 134.3L295.2 136.3L300.2 136.3L294.6 136.8L291.9 141.8L290.2 140.3L291.5 143.3L289.1 146.6L289.7 144.6L287.9 141.2L288.0 144.2L286.2 143.8L288.1 144.7L289.6 151.2L274.1 162.7L274.1 166.6L277.6 175.3L276.7 180.0L274.5 180.0L273.0 178.1L269.8 172.5L269.6 169.2L266.4 166.4L263.6 167.7L260.0 165.6L252.3 165.8L251.1 166.2L252.2 168.6L249.6 169.1L239.3 167.5L231.7 171.4L229.5 173.9L230.2 178.1L228.1 187.7L232.5 196.3L237.7 199.6L244.3 198.0L247.9 196.4L249.2 191.7L258.2 190.2L258.8 192.1L256.0 199.3L254.7 198.6L254.6 204.1L253.0 205.9L263.9 205.6L268.3 207.6L267.2 219.2L271.6 225.0L273.8 225.6L279.0 223.3L286.6 226.0L289.8 223.8L291.9 219.2L296.1 218.8L300.7 215.5L302.4 216.4L300.1 218.3L300.8 224.8L302.7 222.6L301.7 219.5L305.1 218.4L305.7 216.2L310.6 220.7L316.0 220.4L319.7 222.0L321.3 220.4L328.1 220.2L325.7 221.1L326.7 222.4L331.0 223.9L331.5 226.2L335.8 227.8L337.6 231.0L341.3 233.4L350.1 234.0L357.5 238.3L359.7 244.7L361.2 245.2L359.2 249.4L360.0 250.2L364.9 250.7L365.0 253.4L367.2 251.6L375.3 254.3L376.2 257.5L379.4 256.6L388.9 258.0L396.6 263.4L401.1 264.3L403.5 270.4L402.4 275.0L392.6 286.3L390.9 299.6L386.3 310.9L383.4 313.8L376.0 314.9L367.6 319.1L365.3 321.9L364.2 329.7L350.5 345.5L347.4 347.1L343.8 346.8L337.7 344.2L337.5 345.6L341.0 348.0L342.3 352.5L339.6 356.1L335.5 357.6L326.8 357.9L327.4 363.0L325.7 364.0L319.1 364.1L319.5 366.8L322.9 366.8L323.7 368.2L318.9 370.8L317.9 375.1L313.1 376.5L312.3 378.6L317.7 381.2L316.7 383.7L307.9 390.9L310.7 395.4L303.2 396.9L302.8 399.5L291.8 395.2L290.0 385.2L294.1 380.4L289.9 379.6L292.5 377.1L293.5 372.5L296.6 373.5L298.0 367.7L296.1 367.0L295.3 370.5L293.5 370.1L296.6 359.1L295.6 353.2L296.8 353.1L301.6 340.1L301.4 330.2L303.0 326.8L305.1 304.9L304.5 301.0L301.5 298.2L288.9 290.7L278.4 270.0L274.3 267.0L275.2 265.8L273.9 263.2L278.4 257.4L277.8 256.2L276.8 257.5L275.1 256.2L275.2 252.9L277.5 247.9L281.0 246.2L282.1 242.7L285.8 239.3L282.8 226.9L279.0 225.2L276.4 227.5L277.8 229.0L275.3 229.9L274.8 228.3L268.0 226.5L264.0 222.0L263.6 223.5L262.1 222.4L261.9 219.2L256.5 214.1L257.0 213.1L246.6 211.3L237.0 205.0L231.8 206.5L212.5 199.2L207.0 194.6L207.6 190.5L205.5 186.7L196.5 178.9L196.4 176.5L192.7 172.6L188.3 169.6L185.7 163.4L181.2 161.7L181.5 166.2L190.0 175.9L192.6 182.5L196.0 185.6L194.4 186.6L188.4 181.3L188.1 177.7L180.4 173.0L182.9 170.6L179.1 167.9L174.2 158.2L170.8 155.5L164.9 153.9L154.4 138.0L154.1 131.2L155.8 123.5L153.6 116.2L158.0 116.6L159.5 119.2L158.8 113.9L146.0 108.8L144.9 104.6L141.3 103.5L140.8 101.2L133.4 95.8L132.6 93.4L127.6 88.5L120.5 88.3L111.5 84.6L91.3 80.9L88.3 81.5L88.8 83.4L78.6 85.7L79.4 81.3L82.4 80.5L81.6 79.8L72.2 85.1L74.2 86.5L71.6 88.5L59.9 94.5L42.3 98.9L61.9 90.1L63.8 86.3L58.2 87.7L54.6 85.9L50.1 87.0L50.3 84.4L44.9 83.9L40.7 81.9L40.7 80.4L38.6 79.2L42.9 74.6L47.0 74.8L53.4 72.9L51.3 71.1L53.4 70.0L41.8 71.0L33.0 67.6L43.1 65.1L45.4 65.1L45.0 66.5L50.9 66.3L36.8 60.1L38.3 58.7L46.8 57.3L50.3 54.6L65.1 51.8L71.3 53.6L101.1 55.1L120.8 58.6L139.5 55.0L141.4 56.2L144.1 54.2L150.7 57.0L154.4 55.1L154.8 57.2L162.6 56.1L183.6 60.0L179.7 61.4L194.6 61.2L197.6 62.8L200.6 61.4L197.7 60.2L199.5 59.3L205.1 58.9L210.2 61.1L218.2 62.1L226.5 61.7L226.2 60.0L228.7 59.5L233.0 60.4L233.0 63.1L234.8 60.9L237.0 60.9L238.2 58.1L232.0 55.3L232.2 52.2L235.5 50.2L242.0 51.9L245.8 55.0L243.3 56.4L248.5 57.0ZM182.9 46.9L181.5 48.2L187.7 47.3L191.5 48.7L194.7 47.3L199.5 51.0L200.9 49.8L198.9 47.0L204.1 47.0L207.2 48.1L209.8 52.8L219.5 55.5L219.2 56.7L214.6 56.9L216.4 58.0L215.5 59.0L205.7 57.8L185.2 59.6L183.7 58.3L177.5 57.9L174.1 55.7L187.7 54.5L172.5 54.1L171.0 53.0L177.5 51.9L168.3 51.2L172.6 48.0L182.9 46.9ZM209.7 46.1L207.3 47.9L202.9 45.9L209.7 46.1ZM287.9 46.9L279.2 47.9L275.3 46.3L276.8 45.1L283.2 45.4L287.9 46.9ZM259.5 46.8L261.7 48.5L264.3 46.3L271.3 45.1L276.1 48.0L275.7 49.8L283.8 47.9L293.8 50.6L294.2 51.9L299.3 51.2L308.9 54.1L314.0 57.8L308.9 59.1L319.8 61.5L323.8 64.1L328.2 64.3L322.4 69.4L314.7 65.6L311.1 65.9L310.7 67.5L318.6 71.2L320.4 73.9L319.4 75.9L308.9 72.9L316.2 78.0L302.7 75.2L299.3 73.9L300.3 73.1L292.1 70.3L284.1 71.6L281.8 70.6L283.6 68.6L294.6 68.2L293.6 67.2L298.2 63.1L297.4 61.9L286.5 58.6L288.3 57.9L280.7 55.1L274.2 56.3L264.0 55.6L253.7 54.4L251.4 53.4L254.3 52.2L250.3 52.2L249.4 49.3L251.6 46.9L261.6 45.0L259.5 46.8ZM221.2 44.9L229.5 45.1L230.2 45.9L227.6 47.2L231.8 48.4L231.3 50.9L224.1 51.8L215.3 48.6L221.0 48.0L217.9 46.2L221.2 44.9ZM898.9 46.6L888.5 46.2L894.6 44.8L898.9 46.6ZM241.1 47.9L238.1 49.9L235.0 49.8L233.3 46.0L237.5 44.1L248.6 44.8L241.1 47.9ZM165.4 51.7L158.1 53.1L150.2 50.4L155.7 45.3L153.0 43.6L173.5 43.9L179.1 45.9L168.8 48.6L165.4 51.7ZM918.7 41.4L915.5 42.5L905.9 41.2L906.6 40.3L918.7 41.4ZM240.0 41.7L238.5 42.8L231.1 41.9L236.5 39.9L240.0 41.7ZM903.0 40.1L900.8 42.2L886.0 42.7L880.5 40.9L882.0 39.0L885.6 38.5L903.0 40.1ZM226.4 36.9L228.5 38.2L227.3 41.7L215.3 40.1L215.1 38.0L226.4 36.9ZM199.4 38.3L205.9 39.0L206.4 40.3L204.7 41.7L188.3 43.3L183.7 42.4L189.5 41.2L173.0 41.0L179.4 37.6L197.0 40.4L193.1 37.7L195.6 36.7L199.4 38.3ZM659.8 53.6L649.1 53.4L648.4 52.2L643.3 51.5L642.9 50.0L651.2 45.5L648.6 45.1L655.3 42.7L654.5 41.4L669.9 38.2L689.3 36.3L691.3 37.4L662.4 43.6L653.9 49.0L654.5 51.3L659.8 53.6ZM237.0 35.8L245.5 36.7L247.9 37.6L247.3 38.7L252.3 40.0L274.6 39.7L278.2 41.9L272.4 43.2L250.7 43.0L243.3 42.1L242.0 39.2L239.2 38.0L230.2 36.8L231.3 35.7L237.0 35.8ZM177.2 34.3L176.8 36.5L174.7 37.4L158.7 38.6L169.2 34.7L177.2 34.3ZM797.1 36.2L797.9 37.6L808.5 36.9L817.0 39.3L816.3 40.8L803.9 43.9L813.9 44.5L815.4 46.3L821.0 45.1L842.2 47.3L842.4 45.2L852.7 45.7L857.2 47.1L858.5 48.9L856.8 50.1L864.7 53.4L867.4 50.5L871.8 51.7L888.5 51.4L886.5 48.8L890.2 47.6L915.3 49.4L924.9 53.2L941.7 53.1L944.0 54.3L943.6 56.3L947.1 57.1L966.2 56.7L971.0 59.2L974.5 58.3L972.2 56.5L973.5 55.3L988.1 55.9L1000.0 58.4L1000.0 69.5L992.8 70.5L998.3 75.0L997.9 76.9L992.7 76.3L982.4 78.7L973.1 83.7L969.2 81.7L961.9 83.9L960.7 82.9L954.3 83.7L950.0 88.2L950.1 89.3L953.3 90.0L952.9 94.0L950.4 94.1L949.2 96.4L950.3 97.6L945.5 99.0L944.5 102.2L940.4 102.9L939.5 105.7L935.5 108.3L931.8 96.2L933.1 92.3L935.6 89.4L939.9 88.7L954.6 80.2L956.9 76.2L953.5 76.5L951.8 78.8L944.8 81.8L942.5 78.4L935.3 79.3L928.4 84.0L930.7 85.7L920.2 86.7L920.4 84.7L916.1 84.3L912.6 85.7L895.0 86.0L875.4 98.0L879.7 98.3L883.8 100.7L885.6 99.3L888.6 99.5L892.6 102.5L892.7 104.9L890.5 107.7L889.1 115.4L883.9 121.4L874.6 129.4L870.9 131.1L867.4 129.8L861.0 133.5L860.3 136.4L854.3 139.6L853.8 141.1L856.5 142.7L859.6 147.8L858.6 152.5L851.3 154.5L850.3 148.0L852.4 147.5L850.5 145.1L846.4 144.1L848.1 140.1L845.2 139.1L836.3 142.0L839.4 137.7L837.9 136.3L830.6 141.0L827.9 141.1L826.5 142.4L830.3 146.0L832.5 146.8L835.6 144.8L839.9 146.0L840.3 147.4L836.4 148.2L831.0 153.0L834.0 154.6L838.6 162.0L838.6 164.0L836.8 164.8L839.1 167.1L838.0 171.6L836.5 171.8L829.6 181.8L821.9 186.7L807.7 190.6L806.8 193.5L805.2 193.7L805.2 190.6L801.5 189.7L794.1 195.1L793.5 197.1L802.4 207.6L803.7 212.7L803.3 217.6L792.1 226.1L791.9 222.4L787.5 220.5L785.0 216.1L780.1 214.9L780.5 212.7L778.0 212.8L775.6 224.3L777.4 224.4L779.1 229.4L786.0 234.7L789.5 246.4L787.6 246.6L781.6 242.3L778.0 232.0L773.6 226.7L773.2 228.3L774.3 218.2L769.9 203.0L764.9 206.3L761.6 205.4L762.0 199.4L760.2 195.2L756.6 192.6L753.9 186.8L751.4 186.7L750.8 189.3L747.3 188.7L741.6 190.3L740.3 194.0L736.3 195.9L728.3 204.0L723.1 205.8L721.8 221.2L720.4 221.4L719.1 223.5L720.0 224.4L717.4 225.2L715.4 227.9L712.8 225.3L704.3 205.6L701.8 190.7L695.8 192.0L692.1 188.6L693.5 187.6L692.6 186.5L687.3 183.5L684.4 179.4L670.8 180.3L659.4 178.5L656.9 174.6L652.0 176.4L643.1 172.6L639.2 166.3L633.3 166.7L635.6 173.1L639.3 175.9L641.1 181.2L641.7 177.8L643.3 178.3L642.7 181.6L643.9 183.3L650.0 183.0L656.6 176.7L657.9 182.7L663.1 184.5L666.1 188.0L662.5 193.3L660.6 193.8L660.3 197.4L653.5 201.0L653.5 202.1L645.5 204.5L644.9 206.7L635.2 211.1L620.8 214.9L618.3 207.7L618.5 203.4L608.7 190.9L606.9 184.2L604.1 182.5L597.6 172.0L596.2 172.1L597.0 168.1L594.2 173.2L590.1 167.1L599.1 183.5L598.7 185.8L602.4 188.9L604.1 198.3L606.7 200.0L609.1 205.8L620.3 215.6L618.7 217.4L623.9 221.0L642.0 216.6L641.8 220.4L637.4 231.1L632.6 238.3L611.8 257.1L608.9 263.0L607.8 268.0L609.6 269.0L608.9 273.6L612.4 279.9L613.3 290.8L609.6 296.4L603.9 298.9L596.6 305.0L598.9 315.9L597.3 318.0L590.5 321.5L591.4 322.8L589.5 329.9L578.4 341.0L571.6 344.3L562.7 344.1L554.5 346.7L551.0 344.8L549.8 340.6L550.6 337.9L542.3 325.3L539.6 311.4L532.8 300.2L532.7 293.9L534.7 287.6L537.9 283.4L538.0 279.8L533.1 264.0L524.4 253.1L527.2 241.5L526.1 239.6L523.6 236.7L516.4 238.2L512.0 232.6L505.2 232.9L494.5 236.9L487.1 235.6L479.1 237.9L475.0 236.6L465.5 229.8L458.8 219.8L453.9 216.2L453.6 212.2L451.0 209.1L454.3 205.2L455.1 199.7L452.9 189.2L459.9 177.1L464.9 172.1L467.5 171.8L473.4 166.9L472.7 163.4L474.2 159.5L480.8 155.2L483.5 150.7L494.0 152.3L504.1 148.3L526.4 146.2L528.4 146.6L528.3 148.0L530.8 147.5L529.4 148.9L530.4 150.8L528.2 154.6L528.7 156.2L542.3 160.4L543.6 162.8L553.0 165.9L555.7 163.9L555.9 160.4L559.8 158.8L580.3 164.2L586.0 162.3L588.8 164.1L593.8 164.0L596.0 162.4L600.0 153.8L599.4 149.2L600.4 148.2L596.4 147.8L594.5 149.4L590.3 149.7L588.1 148.2L582.5 149.6L576.8 148.2L573.1 143.9L574.5 141.7L572.7 140.4L575.8 137.7L580.1 137.6L581.2 135.5L586.5 135.9L593.1 133.3L597.7 133.2L606.5 136.3L612.1 136.1L615.8 133.4L615.1 131.5L601.9 124.3L606.2 121.6L604.6 120.5L608.7 118.7L597.1 121.5L597.3 123.2L601.5 123.7L600.9 124.7L594.1 126.8L592.6 126.2L593.2 124.9L590.2 124.1L593.3 122.6L592.5 122.0L585.4 120.6L582.3 124.9L580.1 125.2L576.9 131.7L580.0 136.0L576.7 136.1L573.2 138.5L572.4 136.6L569.2 136.3L565.9 137.0L567.8 138.5L566.4 139.0L562.9 138.2L566.8 145.4L564.2 144.7L565.0 146.1L563.3 146.4L564.3 148.8L562.5 148.9L560.2 147.7L558.7 143.6L553.9 138.2L554.3 134.1L544.5 129.1L541.4 124.8L539.6 124.4L538.8 125.5L538.7 123.4L536.5 123.0L534.2 123.9L535.0 127.5L542.1 133.5L544.2 133.4L544.1 134.6L551.3 138.4L550.8 139.4L546.9 137.7L545.7 139.5L547.7 140.5L547.4 141.9L544.7 144.5L543.6 144.7L544.7 141.8L542.8 138.8L533.6 134.2L529.2 130.7L528.3 128.0L524.7 126.8L518.1 130.2L508.6 130.3L508.4 133.6L502.3 136.1L499.2 140.8L500.3 142.4L494.0 148.1L487.9 148.1L485.1 150.1L481.9 147.4L475.3 147.6L475.4 143.7L473.5 142.4L475.6 136.8L473.9 130.5L477.8 128.5L494.7 129.4L496.2 127.7L496.7 122.2L491.8 117.9L487.5 116.8L487.2 114.8L495.5 114.9L494.6 111.7L497.3 112.9L503.7 110.8L504.6 108.5L510.6 106.6L513.1 102.5L522.6 101.3L524.4 99.9L522.6 95.8L523.7 91.4L529.4 89.6L528.5 92.0L530.3 93.2L526.8 95.9L527.6 98.3L530.4 100.0L534.8 98.7L539.2 100.7L549.0 97.6L554.6 98.8L559.1 96.7L558.6 92.3L559.9 90.5L562.6 89.6L564.8 91.6L567.0 91.6L567.9 87.8L565.1 87.2L564.8 85.6L577.7 84.8L580.9 83.3L578.0 81.9L563.5 83.8L559.2 81.3L559.8 78.6L558.5 76.1L559.8 74.5L570.6 69.1L566.4 66.6L561.6 67.4L558.9 69.4L559.4 71.1L549.6 75.7L547.6 79.6L552.2 83.1L549.6 86.2L546.7 86.9L544.1 94.2L540.7 93.9L539.2 96.1L536.0 96.2L528.8 84.8L523.3 88.0L519.6 88.7L515.7 87.3L513.9 77.9L529.2 70.9L541.0 61.6L553.3 56.1L564.0 55.0L568.2 52.7L578.2 52.3L586.9 54.3L583.3 55.0L586.4 56.8L589.3 55.8L601.4 58.2L614.1 62.6L614.2 64.5L606.6 66.7L592.2 64.9L596.7 66.9L597.1 71.1L602.8 72.6L603.2 71.3L601.4 70.1L603.3 69.0L610.0 70.8L612.3 70.1L610.5 68.1L616.9 65.3L622.1 66.5L623.7 64.6L621.4 62.9L622.7 61.2L620.7 59.5L628.5 60.4L630.1 62.0L626.5 62.3L626.6 63.9L628.7 64.8L649.2 58.7L651.3 58.9L648.6 60.6L663.3 58.7L666.5 60.3L669.7 58.5L666.8 56.9L668.2 56.0L676.4 56.8L690.3 60.9L692.2 59.4L689.3 57.3L685.9 57.1L686.8 55.8L685.3 52.7L690.4 50.2L692.2 47.7L701.6 47.8L702.2 49.4L699.6 51.6L702.2 54.5L701.6 58.3L704.6 60.0L698.0 65.8L701.2 66.2L708.5 61.8L706.9 60.2L708.2 58.4L705.1 58.1L704.4 56.6L706.7 53.8L703.1 51.5L708.0 49.7L707.4 47.7L710.2 49.2L709.1 51.8L712.1 52.4L710.8 50.3L715.5 49.3L726.4 50.7L723.9 48.4L723.6 45.4L741.2 44.6L738.9 43.2L742.1 41.3L759.0 38.8L779.9 37.7L783.3 35.3L789.9 34.2L794.6 35.1L790.8 35.8L797.1 36.2ZM193.9 34.2L184.6 34.1L194.8 33.3L193.9 34.2ZM568.7 33.7L557.6 34.2L559.5 33.5L557.8 32.6L563.6 32.1L568.7 33.7ZM195.4 31.7L187.4 32.2L190.3 31.0L195.4 31.7ZM233.8 33.2L227.4 33.1L226.0 30.9L234.6 32.2L233.8 33.2ZM222.1 32.4L223.1 33.6L207.8 32.3L210.5 31.5L207.0 29.7L219.9 31.1L222.1 32.4ZM791.9 32.5L776.2 33.6L783.6 29.6L792.7 31.4L791.9 32.5ZM550.7 28.6L559.8 30.7L552.9 31.8L547.6 36.6L544.2 36.7L538.2 35.1L540.7 34.1L531.2 30.9L529.0 28.7L547.2 27.6L550.7 28.6ZM570.7 26.6L576.1 27.6L564.0 29.4L548.2 26.9L570.7 26.6ZM642.0 26.3L632.2 27.7L629.2 27.1L630.8 26.2L624.6 26.1L643.1 25.8L642.0 26.3ZM777.6 30.9L763.8 30.4L753.3 26.8L766.5 24.3L778.3 28.4L777.6 30.9ZM258.3 28.7L261.6 29.6L247.8 32.7L242.0 32.4L239.0 31.2L241.3 29.5L236.2 29.5L231.4 27.3L238.1 25.1L236.8 24.4L243.3 24.3L256.1 26.9L258.3 28.7ZM309.7 19.1L328.2 20.5L312.1 23.6L318.1 23.6L302.3 28.3L286.4 29.7L290.2 30.0L288.3 30.5L290.6 31.9L278.4 35.5L283.6 36.7L276.2 38.4L251.4 37.6L251.1 36.2L256.2 35.6L254.8 33.6L264.0 34.6L255.7 32.3L263.6 29.6L258.5 27.1L272.6 26.5L256.7 26.3L245.6 22.5L262.5 20.4L268.9 21.3L271.1 19.8L279.7 19.1L309.7 19.1ZM424.7 18.0L442.1 20.2L411.4 21.7L438.7 23.0L435.6 24.6L456.2 22.5L464.5 23.0L466.1 24.2L444.3 27.3L450.7 27.4L445.3 31.2L445.4 34.3L448.7 36.2L439.8 37.1L444.9 38.6L445.6 41.0L442.6 41.2L446.2 43.6L440.0 43.8L443.2 45.0L442.3 45.9L434.5 46.4L438.0 48.3L438.1 49.5L431.1 49.1L438.5 51.5L439.6 53.7L434.6 54.2L429.0 51.6L430.0 53.5L426.8 54.9L437.9 55.2L422.9 59.8L411.7 60.8L405.0 64.8L389.4 68.2L387.0 69.9L385.6 73.7L381.1 75.9L382.2 78.1L379.5 83.1L365.9 80.9L356.6 73.3L354.8 69.0L350.9 66.4L351.9 64.3L350.1 63.4L352.8 60.1L357.0 59.1L358.7 55.8L351.5 57.5L348.1 56.6L349.0 53.3L357.2 54.0L350.0 51.3L344.9 51.0L348.0 48.4L340.8 42.5L337.2 41.4L337.3 40.2L329.8 38.6L309.7 38.7L301.7 36.1L314.5 35.1L296.4 33.2L296.8 32.1L317.5 29.5L318.5 28.4L311.0 27.5L327.1 24.1L326.0 22.9L341.1 21.7L352.7 22.5L360.0 21.0L376.3 23.2L369.7 21.7L370.1 20.5L392.7 17.9L424.7 18.0Z";

  const projectGeo = (lat, lon) => [
    (lon + 180) / 360 * MAP_W,
    (90 - lat) / 180 * MAP_H
  ];

  function svgNode(name, attrs) {
    const node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(key => node.setAttribute(key, attrs[key]));
    return node;
  }

  let leafletLoader;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (!leafletLoader) {
      const cssSources = [
        'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
        'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
      ];
      const jsSources = [
        'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
        'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
      ];
      cssSources.forEach(href => {
        if (document.querySelector('link[href="' + href + '"]')) return;
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = href;
        document.head.append(css);
      });
      leafletLoader = new Promise((resolve, reject) => {
        let index = 0;
        const attempt = () => {
          if (window.L) { resolve(window.L); return; }
          if (index >= jsSources.length) { reject(new Error('Map library could not be loaded')); return; }
          const script = document.createElement('script');
          script.src = jsSources[index++];
          script.async = true;
          let settled = false;
          const next = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            script.remove();
            attempt();
          };
          const timer = window.setTimeout(next, 6000);
          script.onload = () => {
            if (window.L) { settled = true; window.clearTimeout(timer); resolve(window.L); }
            else next();
          };
          script.onerror = next;
          document.head.append(script);
        };
        attempt();
      });
    }
    return leafletLoader;
  }

  function networkMap(host, wrapper, title, initial, zoomPosition = 'topright') {
    const controller = {map:null, pending:initial, onSelect:null, markers:{}, flyTo(city){
      this.pending=city;
      if(this.map){this.map.flyTo([city.lat,city.lon],5,{duration:1.15});this.markers[city.code]?.openPopup();}
    }};
    host.classList.add('enair-map-canvas');
    host.setAttribute('role','region');
    host.setAttribute('aria-label',title);
    host.innerHTML='<div class="enair-leaflet-map"></div>';
    const mapEl=host.firstElementChild;
    const layerControl=document.createElement('div');
    layerControl.className='enair-map-layers';
    layerControl.setAttribute('aria-label','Map style');
    layerControl.innerHTML='<button type="button" data-layer="streets" aria-pressed="true">Map</button><button type="button" data-layer="satellite" aria-pressed="false">Satellite</button>';
    wrapper.append(layerControl);
    loadLeaflet().then(L=>{
      const map=L.map(mapEl,{zoomControl:false,scrollWheelZoom:false,worldCopyJump:true,zoomSnap:.25}).setView([initial.lat,initial.lon],2.25);
      controller.map=map;
      const street=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'});
      const satellite=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles &copy; Esri'});
      const labels=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,opacity:.9,attribution:'Labels &copy; Esri'});
      street.addTo(map);
      const setLayer=kind=>{
        const isSatellite=kind==='satellite';
        if(map.hasLayer(street))map.removeLayer(street);
        if(map.hasLayer(satellite))map.removeLayer(satellite);
        if(map.hasLayer(labels))map.removeLayer(labels);
        if(isSatellite){satellite.addTo(map);labels.addTo(map);}else street.addTo(map);
        layerControl.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.layer===kind)));
      };
      layerControl.querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>setLayer(button.dataset.layer)));
      L.control.zoom({position:zoomPosition}).addTo(map);
      Object.entries(mapLocations).forEach(([name,city])=>{
        const icon=L.divIcon({className:'',html:`<span class="enair-map-pin"><i></i><b>${name}</b></span>`,iconSize:[32,40],iconAnchor:[16,36],popupAnchor:[0,-32]});
        const marker=L.marker([city.lat,city.lon],{icon,title:city.name,alt:`Explore ${city.name}`}).addTo(map);
        marker.bindPopup(`<div class="enair-map-popup"><strong>${name}</strong><span>${city.code} · ${city.name}</span><small>Click to explore this destination</small></div>`);
        marker.on('click',()=>{controller.onSelect?.(name,city);map.flyTo([city.lat,city.lon],5,{duration:1.15});});
        controller.markers[city.code]=marker;
      });
      if(controller.pending!==initial)controller.flyTo(controller.pending);
      const refresh = () => map.invalidateSize();
      requestAnimationFrame(refresh);
      window.setTimeout(refresh, 400);
      window.setTimeout(refresh, 1500);
      window.addEventListener('resize', refresh);
      if('IntersectionObserver' in window){
        const observer=new IntersectionObserver(entries=>{
          entries.forEach(entry=>{if(entry.isIntersecting){refresh();}});
        },{threshold:0.05});
        observer.observe(mapEl);
      }
    }).catch(error=>{
      console.error('Unable to load the interactive map.',error);
      mapEl.innerHTML='<div class="enair-map-error">The map could not load. Check your internet connection and refresh.</div>';
    });
    return controller;
  }
  const flights = [
    {no:'eN-102', aircraft:'A350-H2 (Hydrogen)', from:'JFK', to:'LHR', dep:'08:15 AM', arr:'20:30 PM', duration:'7h 15m', price:244510},
    {no:'eN-108', aircraft:'A350-H2 (Hydrogen)', from:'JFK', to:'LHR', dep:'11:30 AM', arr:'23:45 PM', duration:'7h 15m', price:254800},
    {no:'eN-214', aircraft:'A350-H2 (Hydrogen)', from:'JFK', to:'LHR', dep:'15:00 PM', arr:'03:20 AM', duration:'7h 15m', price:235200}
  ];

  const page = location.pathname.split('/').pop() || 'index.html';
  const is = name => page === name;
  const clean = s => (s || '').replace(/\s+/g, ' ').trim();
  const dateValue = date => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const addDays = (date, days) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  };
  const today = new Date();
  const leafs = () => [...document.querySelectorAll('div,span,button,a')].filter(el => {
    if (!clean(el.textContent)) return false;
    return ![...el.children].some(c => /^(DIV|SPAN|BUTTON|A)$/.test(c.tagName));
  });
  const find = (text, occurrence = 0) => leafs().filter(x => clean(x.textContent).toLowerCase() === text.toLowerCase())[occurrence] || null;
  const findAll = text => leafs().filter(x => clean(x.textContent).toLowerCase() === text.toLowerCase());
  const go = url => { if (url) location.href = url; };
  const state = Object.assign({
    from:'JFK', fromName:'New York, USA', to:'LHR', toName:'London, UK', trip:'Round-trip',
    cabin:'Economy', adults:2, children:0, flight:null, fare:'Flex',
    departureDate:dateValue(addDays(today, 14)), returnDate:dateValue(addDays(today, 21))
  }, JSON.parse(localStorage.getItem('enairState') || '{}'));
  if (!state.departureDate || state.departureDate < dateValue(today)) state.departureDate = dateValue(addDays(today, 14));
  if (!state.returnDate || state.returnDate < state.departureDate) state.returnDate = dateValue(addDays(new Date(`${state.departureDate}T00:00:00`), 7));
  const save = () => localStorage.setItem('enairState', JSON.stringify(state));
  const CURRENCY_STORAGE_KEY = 'site_currency';
  const KZT_PER_USD = 490;
  const LANGUAGE_STORAGE_KEY = 'site_language';
  let activeLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY) === 'ru' ? 'ru' : 'en';
  const storedCurrency = localStorage.getItem(CURRENCY_STORAGE_KEY);
  let activeCurrency = storedCurrency === 'USD' ? 'USD' : 'KZT';
  function formatPriceKzt(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value)) return '';
    const rounded = activeCurrency === 'USD' ? Math.round(value / KZT_PER_USD) : Math.round(value);
    return `${activeCurrency === 'USD' ? '$' : '₸'}${rounded.toLocaleString('en-US')}`;
  }
  function updateCurrencyPrices(root = document) {
    if (window.enairLocalizationEnabled && window.enairLocalization) { window.enairLocalization.applyPrices(root); return; }
    root.querySelectorAll('[data-price-kzt]').forEach(element => {
      if (element.dataset.priceIncluded === 'true') { element.textContent = 'Included'; return; }
      const formatted = formatPriceKzt(element.dataset.priceKzt);
      if (!formatted) {
        console.error('Skipping a price element with invalid data-price-kzt.', element);
        return;
      }
      element.textContent = `${element.dataset.pricePrefix || ''}${formatted}${element.dataset.priceSuffix || ''}`;
    });
  }
  window.enairUpdateCurrencyPrices = updateCurrencyPrices;
  const authStorageKey = 'enairUser';
  const readAuthUser = () => {
    const saved = localStorage.getItem(authStorageKey);
    if (!saved) return null;
    try {
      const user = JSON.parse(saved);
      return user && typeof user.email === 'string' ? user : null;
    } catch (error) {
      console.error('Unable to read the saved eNAir user session.', error);
      return null;
    }
  };
  let activeUser = readAuthUser();
  let pendingAuthAction = null;

  // Адаптив лежит отдельным файлом responsive.css, чтобы не править 21 страницу.
  function injectResponsive() {
    if (document.getElementById('enair-responsive')) return;
    const link = document.createElement('link');
    link.id = 'enair-responsive';
    link.rel = 'stylesheet';
    link.href = 'responsive.css';
    document.head.appendChild(link);
  }

  function injectCSS() {
    if (document.getElementById('enair-enhancements')) return;
    const s = document.createElement('style'); s.id = 'enair-enhancements';
    s.textContent = `
      .enair-clickable{cursor:pointer!important;transition:filter .15s,transform .15s,box-shadow .15s}.enair-clickable:hover{filter:brightness(.97);transform:translateY(-1px)}
      .enair-clickable:focus-visible{outline:2px solid #06b6d4;outline-offset:3px}
      .enair-selected{box-shadow:0 0 0 2px #06b6d4 inset!important}
      .enair-toast{position:fixed;z-index:99999;left:50%;bottom:28px;transform:translateX(-50%);background:#0f172a;color:#fff;padding:12px 18px;border-radius:12px;font:600 14px system-ui;box-shadow:0 10px 30px rgba(15,23,42,.25)}
      .enair-modal-backdrop{position:fixed;inset:0;z-index:99990;background:rgba(15,23,42,.38);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:20px}
      .enair-modal{width:min(560px,calc(100vw - 40px));max-height:80vh;overflow:auto;background:#fff;border-radius:20px;padding:24px;box-shadow:0 24px 80px rgba(15,23,42,.28);font:14px system-ui;color:#0f172a}
      .enair-modal h3{margin:0 0 6px;font-size:22px}.enair-modal p{color:#64748b;margin:0 0 18px}.enair-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .enair-choice{border:1px solid #e2e8f0;background:#fff;border-radius:12px;padding:12px;text-align:left;cursor:pointer}.enair-choice:hover{border-color:#06b6d4;background:#f8fafc}
      .enair-choice strong{display:block}.enair-choice span{color:#64748b;font-size:12px}.enair-modal-close{float:right;border:0;background:#f1f5f9;border-radius:50%;width:32px;height:32px;cursor:pointer;font-size:18px}
      .enair-filter-hidden{display:none!important}.enair-card-hover{transition:transform .18s,box-shadow .18s}.enair-card-hover:hover{transform:translateY(-3px);box-shadow:0 14px 35px rgba(15,23,42,.10)}
      .enair-editable{cursor:text!important}.enair-editable:focus{outline:2px solid #06b6d4;border-radius:4px}
      .enair-confirm{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:20px}.enair-confirm-card{background:#fff;border-radius:24px;padding:32px;max-width:480px;text-align:center;box-shadow:0 30px 100px rgba(0,0,0,.3)}
      .enair-confirm-icon{width:64px;height:64px;border-radius:50%;background:#ecfeff;color:#0891b2;display:grid;place-items:center;font-size:30px;margin:0 auto 16px}.enair-confirm-card h2{margin:0 0 8px}.enair-confirm-card p{color:#64748b;line-height:1.6}.enair-confirm-card button{border:0;background:#0f172a;color:#fff;border-radius:10px;padding:11px 18px;cursor:pointer}
      /* Чек после оплаты */
      .enair-receipt{position:fixed;inset:0;z-index:100001;display:flex;align-items:flex-start;justify-content:center;padding:32px 20px;overflow:auto;background:rgba(15,23,42,.6);backdrop-filter:blur(6px)}
      .enair-receipt-card{position:relative;width:min(560px,100%);margin:auto;background:#fff;border-radius:24px;padding:32px;box-shadow:0 30px 90px rgba(15,23,42,.35);font:14px 'Geist',sans-serif;color:#0f172a}
      .enair-receipt-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px}
      .enair-receipt-brand{font:800 20px 'Outfit',sans-serif;letter-spacing:-.02em}
      .enair-receipt-status{border-radius:999px;background:#ecfdf5;color:#047857;font:700 11px 'Geist',sans-serif;letter-spacing:.08em;padding:6px 12px}
      .enair-receipt-title{margin:0 0 4px;font:800 26px 'Outfit',sans-serif}
      .enair-receipt-ref{margin:0 0 20px;color:#64748b}
      .enair-receipt-ref strong{color:#0f172a;font-weight:700;letter-spacing:.04em}
      .enair-receipt-rows{display:grid;gap:10px;padding:18px 0;border-top:1px dashed #e2e8f0;border-bottom:1px dashed #e2e8f0}
      .enair-receipt-row{display:flex;justify-content:space-between;gap:16px}
      .enair-receipt-key{color:#64748b;flex-shrink:0}
      .enair-receipt-value{text-align:right;font-weight:600}
      .enair-receipt-money{padding:18px 0 0;display:grid;gap:8px}
      .enair-receipt-seats{margin:0 0 6px;color:#0891b2;font-weight:600}
      .enair-receipt-breakdown{display:grid;gap:6px}
      .enair-receipt-line{display:flex;justify-content:space-between;gap:16px;color:#475569}
      .enair-receipt-total{margin:8px 0 0;font:800 28px 'Outfit',sans-serif;color:#0f172a}
      .enair-receipt-caption{margin:0;color:#94a3b8;font-size:12px}
      .enair-receipt-note{margin:18px 0 0;color:#64748b;font-size:12px;line-height:1.6}
      .enair-receipt-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
      .enair-receipt-print{border:0;border-radius:12px;background:linear-gradient(110deg,#06b6d4,#8b5cf6);color:#fff;font:700 14px 'Geist',sans-serif;padding:12px 18px;cursor:pointer}
      .enair-receipt-close{border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#0f172a;font:600 14px 'Geist',sans-serif;padding:12px 18px;cursor:pointer}
      .enair-flight-soldout{opacity:.55;cursor:not-allowed!important}
      .enair-issuing{opacity:.75;pointer-events:none}
      /* В печати остаётся только чек: кнопка «Print / Save PDF» даёт чистый PDF. */
      @media print{
        body{background:#fff!important}
        body>*{display:none!important}
        body>.enair-receipt{display:block!important;position:static!important;padding:0!important;background:#fff!important;overflow:visible!important;backdrop-filter:none!important}
        body>.enair-receipt .enair-receipt-card{width:100%!important;max-width:none!important;margin:0!important;border:1px solid #e2e8f0!important;border-radius:0!important;box-shadow:none!important}
        .enair-receipt-actions{display:none!important}
      }
      .enair-auth-actions{display:flex;align-items:center;gap:10px;flex-shrink:0;margin-left:12px;font:500 13px 'Geist',sans-serif}
      .enair-auth-email{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#334155}
      .enair-auth-trigger,.enair-auth-logout{border:1px solid #e2e8f0;border-radius:999px;background:#fff;color:#0f172a;padding:10px 14px;font:600 13px 'Geist',sans-serif;white-space:nowrap;cursor:pointer}
      .enair-auth-trigger{background:#0f172a;color:#fff;border-color:#0f172a}
      .enair-auth-backdrop{position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,42,.56);backdrop-filter:blur(6px)}
      .enair-auth-dialog{position:relative;width:min(420px,100%);box-sizing:border-box;border:1px solid #e2e8f0;border-radius:24px;background:#fff;padding:32px;box-shadow:0 28px 90px rgba(15,23,42,.28);font:14px 'Geist',sans-serif;color:#0f172a}
      .enair-auth-close{position:absolute;top:16px;right:16px;width:36px;height:36px;border:0;border-radius:50%;background:#f1f5f9;color:#334155;font-size:22px;cursor:pointer}
      .enair-auth-dialog h2{margin:0 40px 8px 0;font:700 26px 'Outfit',sans-serif}
      .enair-auth-description{margin:0 0 22px;color:#64748b;line-height:1.5}
      .enair-auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:20px;padding:4px;border-radius:12px;background:#f1f5f9}
      .enair-auth-tab{border:0;border-radius:9px;background:transparent;padding:10px;color:#64748b;font:600 14px 'Geist',sans-serif;cursor:pointer}
      .enair-auth-tab[aria-selected="true"]{background:#fff;color:#0f172a;box-shadow:0 1px 4px rgba(15,23,42,.12)}
      .enair-auth-form{display:grid;gap:14px}
      .enair-auth-field{display:grid;gap:7px;color:#334155;font-weight:600}
      .enair-auth-field input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:11px;padding:12px 13px;font:400 15px 'Geist',sans-serif;color:#0f172a}
      .enair-auth-field input:focus{outline:2px solid rgba(6,182,212,.3);border-color:#06b6d4}
      .enair-auth-submit{border:0;border-radius:11px;background:linear-gradient(110deg,#06b6d4,#8b5cf6);padding:13px;color:#fff;font:700 15px 'Geist',sans-serif;cursor:pointer}
      .enair-auth-submit:disabled{opacity:.65;cursor:wait}
      .enair-auth-message{min-height:20px;margin:0;color:#b91c1c;line-height:1.4}
      .enair-auth-message:empty{display:none}
      .enair-header-controls{display:flex;align-items:center;gap:8px;flex-shrink:0;margin-left:12px}
      .enair-switch-group{display:inline-flex;align-items:center;gap:3px;padding:4px;border:1px solid #e7eaf1;border-radius:14px;background:rgba(255,255,255,.92);box-shadow:0 5px 16px rgba(15,23,42,.08)}
      .enair-switch-group button{border:0;border-radius:10px;background:transparent;padding:8px 11px;color:#64748b;font:700 12px 'Geist',sans-serif;cursor:pointer;transition:background .18s,color .18s,transform .18s}
      .enair-switch-group button:hover{background:#f3f4ff;color:#4f46e5;transform:translateY(-1px)}
      .enair-switch-group button.is-active{background:linear-gradient(115deg,#06b6d4,#8b5cf6);color:#fff;box-shadow:0 4px 10px rgba(99,102,241,.28)}
      .enair-currency-switch button{min-width:52px}
      .nav .enair-header-controls{margin-left:8px}
      .enair-header-controls{position:relative}
      .menu-mobile{display:none;border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 14px;color:#0f172a;font:600 14px 'Geist',sans-serif;cursor:pointer}
      @media(max-width:900px){.enair-auth-actions{margin-left:0}.enair-auth-email{max-width:120px}}
      @media(max-width:900px){.enair-header-controls{margin-left:0}.menu-mobile{display:block}.navigation-2>[class^="book-now-"]{display:none!important}}
      @media(max-width:480px){.enair-header-controls{gap:4px}.enair-switch-group{padding:3px;gap:1px}.enair-switch-group button{padding:7px 8px;font-size:11px}.enair-auth-actions{gap:4px}.enair-auth-trigger,.enair-auth-logout{padding:8px;font-size:12px}.enair-auth-email{max-width:56px}.enair-auth-dialog{padding:26px 20px}.menu-mobile{padding:8px 10px!important;font-size:12px!important}}
      @media(max-width:360px){.sticky-navigation-2 .logo-group-3,.navigation-2 .brand-3{width:40px!important}.sticky-navigation-2 .enair-6,.navigation-2 .wordmark-6{display:none!important}}
      @media(max-width:900px){
        body{overflow-x:clip}
        [class*="sticky-navigation-"],[class*="navigation-"]{padding-left:20px!important;padding-right:20px!important}
        [class*="nav-links-"],[class*="links-"]{display:none!important}
        [class*="footer-content-"]{display:flex!important;flex-wrap:wrap!important;gap:24px!important}
        [class*="footer-content-"]>*{flex:1 1 140px!important;min-width:0}
        [class*="footer-brand-col-"]{flex:1 1 100%!important;width:auto!important}
        [class*="footer-bottom-"]{flex-wrap:wrap!important;gap:16px!important}
        .map-section-home-89{overflow:hidden}
      }
      /* Своя векторная карта: SVG внутри блока, без внешних библиотек */      .enair-map-canvas{position:absolute;inset:0;overflow:hidden}
      .enair-vector-map{display:block;width:100%;height:100%;cursor:grab;touch-action:none;user-select:none;
        background-color:#e8f5ff;
        background-image:radial-gradient(ellipse at 15% 20%,rgba(6,182,212,.14),transparent 45%),radial-gradient(ellipse at 85% 80%,rgba(139,92,246,.10),transparent 42%)}
      .enair-map-dragging .enair-vector-map{cursor:grabbing}
      .enair-map-ocean{fill:#e8f5ff}
      .enair-map-graticule line{stroke:#c6e1ee;stroke-width:.7;vector-effect:non-scaling-stroke}
      .enair-map-land{fill:#cfe8dc;stroke:#a8d1c0;stroke-width:.9;stroke-linejoin:round;vector-effect:non-scaling-stroke}
      .enair-map-route{fill:none;stroke:#8b5cf6;stroke-width:1.7;stroke-dasharray:5 7;opacity:.75;vector-effect:non-scaling-stroke}
      .enair-map-hub{cursor:pointer;outline:none}
      .enair-map-hub .hub-halo{fill:transparent}
      .enair-map-hub .hub-dot{fill:#ffffff;stroke:#06b6d4;stroke-width:2;vector-effect:non-scaling-stroke;transition:fill .15s,stroke .15s}
      .enair-map-hub:hover .hub-dot,.enair-map-hub:focus-visible .hub-dot{fill:#06b6d4;stroke:#0e7490}
      .enair-map-hub:focus-visible .hub-halo{stroke:#06b6d4;stroke-width:2;fill:rgba(6,182,212,.12);vector-effect:non-scaling-stroke}
      .enair-map-hub .hub-label{font-family:'Geist',sans-serif;font-weight:600;font-size:var(--hub-label-size,11px);fill:#0f172a;text-anchor:middle;opacity:0;transition:opacity .2s;pointer-events:none;paint-order:stroke;stroke:#eef5f7;stroke-width:3;stroke-linejoin:round}
      .enair-map-hub[data-active="true"] .hub-label,.enair-map-hub:hover .hub-label,.enair-map-zoomed .hub-label{opacity:1}
      .enair-map-hub[data-active="true"] .hub-dot{fill:#06b6d4;stroke:#0e7490}
      .enair-map-zoom{position:absolute;z-index:3;display:flex;flex-direction:column;gap:6px}
      .enair-map-zoom.topright{top:16px;right:16px}
      .enair-map-zoom.bottomleft{bottom:74px;left:16px}
      .enair-map-zoom button{width:32px;height:32px;border:1px solid #e2e8f0;border-radius:9px;background:rgba(255,255,255,.94);color:#0f172a;font:700 16px/1 'Geist',sans-serif;cursor:pointer;box-shadow:0 4px 12px rgba(15,23,42,.08);padding:0}
      .enair-map-zoom button:hover{background:#ffffff;color:#0891b2}
      .enair-map-tooltip{position:absolute;z-index:4;transform:translate(-50%,-145%);background:#0f172a;color:#fff;font:600 12px 'Geist',sans-serif;padding:5px 9px;border-radius:8px;pointer-events:none;white-space:nowrap;box-shadow:0 6px 18px rgba(15,23,42,.25)}
      .enair-map-tooltip[hidden]{display:none}
      .enair-leaflet-map{position:absolute;inset:0;width:100%;height:100%;z-index:0;background:#e9f3f7}
      .enair-map-canvas{position:absolute;inset:0;overflow:hidden;border-radius:inherit}
      .enair-map-canvas .leaflet-container{width:100%;height:100%;font:13px 'Geist',sans-serif;background:#e9f3f7}
      .enair-map-layers{position:absolute;z-index:700;top:14px;left:14px;display:flex;gap:4px;padding:5px;border:1px solid rgba(255,255,255,.75);border-radius:15px;background:rgba(255,255,255,.88);box-shadow:0 8px 24px rgba(15,23,42,.2);backdrop-filter:blur(14px)}
      .enair-map-layers button{border:0;border-radius:10px;padding:9px 13px;background:transparent;color:#475569;font:700 12px 'Geist',sans-serif;cursor:pointer;transition:.2s}
      .enair-map-layers button:hover{background:#f1f5f9;color:#4f46e5}
      .enair-map-layers button[aria-pressed="true"]{color:#fff;background:linear-gradient(115deg,#06b6d4,#8b5cf6);box-shadow:0 4px 12px rgba(99,102,241,.28)}
      .enair-map-picker{bottom:34px!important;border-color:rgba(255,255,255,.9)!important;background:rgba(255,255,255,.82)!important;backdrop-filter:blur(16px)!important}
      .enair-map-city,.enair-destination-map-city{border:1px solid rgba(255,255,255,.9)!important;background:rgba(255,255,255,.94)!important;color:#334155!important;box-shadow:0 5px 14px rgba(15,23,42,.13)!important;transition:transform .18s,box-shadow .18s,background .18s!important}
      .enair-map-city:hover,.enair-destination-map-city:hover{transform:translateY(-2px);box-shadow:0 8px 18px rgba(99,102,241,.2)!important}
      .enair-map-city[aria-pressed="true"],.enair-destination-map-city[aria-pressed="true"]{background:linear-gradient(115deg,#06b6d4,#8b5cf6)!important;border-color:transparent!important;color:#fff!important}
      .enair-destination-map-picker{top:68px!important;pointer-events:none}
      .enair-map-pin{position:relative;display:block;width:32px;height:40px;font:700 11px 'Geist',sans-serif;color:#0f172a;text-shadow:0 1px 3px #fff,1px 0 3px #fff,-1px 0 3px #fff}
      .enair-map-pin i{position:absolute;left:8px;bottom:1px;display:block;width:13px;height:13px;border:3px solid #fff;border-radius:50%;background:#8b5cf6;box-shadow:0 0 0 3px rgba(139,92,246,.28),0 4px 12px rgba(15,23,42,.3);transition:transform .15s,background .15s}
      .enair-map-pin b{position:absolute;left:27px;bottom:9px;white-space:nowrap}
      .leaflet-marker-icon:hover .enair-map-pin i{background:#06b6d4;transform:scale(1.2)}
      .enair-map-layers button{white-space:nowrap}
      .enair-leaflet-map .leaflet-control-attribution{font-size:10px}
      @media(max-width:600px){.enair-map-layers{top:10px;left:10px}.enair-map-layers button{padding:8px 10px}.enair-map-pin b{font-size:10px}.enair-map-picker{bottom:34px!important}.enair-destination-map-picker{top:66px!important}}
      .enair-map-popup{display:grid;gap:4px;min-width:150px;font-family:'Geist',sans-serif}
      .enair-map-popup strong{font-size:15px;color:#0f172a}
      .enair-map-popup span{font-size:12px;color:#475569}
      .enair-map-popup small{margin-top:4px;color:#0891b2;font-weight:600}
      .enair-map-error{display:grid;place-items:center;height:100%;padding:24px;text-align:center;background:linear-gradient(135deg,#e0f2fe,#f5f3ff);color:#334155;font:600 14px 'Geist',sans-serif}
      .leaflet-control-zoom a{color:#334155!important}
      .map-illustration-95>.enair-map-frame{background:transparent}
      .enair-map-frame{z-index:0}
      .detailed-high-tech-map-46{position:relative;z-index:0}
      /* --- Живость страниц: появление секций, акценты, микроанимации ------- */
      html{scroll-behavior:smooth}
      body{background:#f8fafc;color:#0f172a}
      .enair-reveal{opacity:0;transform:translateY(16px);transition:opacity .55s cubic-bezier(.22,.61,.36,1),transform .55s cubic-bezier(.22,.61,.36,1)}
      .enair-reveal-in{opacity:1;transform:none}
      [class*="nav-links-"]>div{position:relative}
      [class*="nav-links-"]>div::after{content:'';position:absolute;left:0;right:0;bottom:-7px;height:2px;border-radius:2px;background:linear-gradient(90deg,#06b6d4,#8b5cf6);transform:scaleX(0);transform-origin:left center;transition:transform .24s ease}
      [class*="nav-links-"]>div:hover::after,[class*="nav-links-"]>div:focus-within::after{transform:scaleX(1)}
      .enair-db-flight-select:hover,.enair-fare-continue:hover,.enair-auth-submit:hover,.enair-receipt-print:hover{box-shadow:0 10px 26px rgba(139,92,246,.32)}
      .enair-map-city{transition:transform .16s ease,background .16s ease}
      .enair-map-city:hover{transform:translateY(-1px)}
      .enair-toast{animation:enair-toast-in .22s ease-out}
      @keyframes enair-toast-in{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}
      @media(prefers-reduced-motion:reduce){
        html{scroll-behavior:auto}
        .enair-reveal{opacity:1!important;transform:none!important;transition:none!important}
      }
      @media(max-width:700px){.enair-grid{grid-template-columns:1fr}}
    `; document.head.appendChild(s);
  }

  // Плавное появление секций при прокрутке. Первый экран не трогаем, чтобы
  // страница не «мигала» при загрузке; уважаем настройку «меньше движения».
  function injectReveal() {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.querySelector('body > div');
    if (!root) return;
    const items = [...root.children].filter((element, index) => {
      if (index === 0) return false;
      const style = window.getComputedStyle(element);
      if (style.position === 'fixed' || style.position === 'sticky' || style.position === 'absolute') return false;
      return element.getBoundingClientRect().height > 180;
    });
    if (!items.length) return;
    items.forEach(element => element.classList.add('enair-reveal'));
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('enair-reveal-in');
        observer.unobserve(entry.target);
      });
    }, {rootMargin: '0px 0px -6% 0px', threshold: 0.04});
    items.forEach(element => observer.observe(element));
    // Страховка: если наблюдатель почему-то не сработал, показываем всё сами.
    window.setTimeout(() => {
      items.forEach(element => element.classList.add('enair-reveal-in'));
    }, 9000);
  }

  // The Flask API is Russian-first; the interface is English-first, so the
  // visible message is mapped here instead of leaking the raw server text.
  const SERVER_MESSAGES = {
    'Укажите email и пароль':'Enter your email and password.',
    'Пароль должен быть не короче 8 символов':'The password must be at least 8 characters long.',
    'Пользователь с таким email уже существует':'An account with this email already exists.',
    'Неверный email или пароль':'Incorrect email or password.',
    'Сервис регистрации временно недоступен':'Registration is temporarily unavailable.',
    'Сервис авторизации временно недоступен':'Sign-in is temporarily unavailable.',
    'Доступ запрещен. Пожалуйста, войдите в систему.':'Please sign in to continue.',
    'Сервис бронирования временно недоступен':'Booking is temporarily unavailable.',
    'Бронь с таким номером не найдена':'No booking was found with that reference.',
    'Пустой запрос':'The request was empty.'
  };
  const serverMessage = text => SERVER_MESSAGES[text] || text;
  function toast(msg) { const old = document.querySelector('.enair-toast'); if(old) old.remove(); const t=document.createElement('div'); t.className='enair-toast'; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),2200); }
  function clickable(el, handler) {
    if(!el || el.dataset.enairBound) return; el.dataset.enairBound='1'; el.classList.add('enair-clickable');
    if (!/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      el.setAttribute('tabindex','0');
      el.setAttribute('role','button');
    }
    el.addEventListener('click', e=>{e.preventDefault();handler(e)}); el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();handler(e)}});
  }
  function clickableTarget(el) {
    const parent = el && el.parentElement;
    if (!parent || parent.children.length > 4) return el;
    const className = typeof parent.className === 'string' ? parent.className : '';
    return /^frame-/i.test(className) || /(?:button|cta|book-now|search-button)/i.test(className) ? parent : el;
  }
  function bindText(text, handler, occurrence=0){
    const el=find(text,occurrence); if(!el) return;
    clickable(clickableTarget(el),handler);
  }
  function modal(title, subtitle, body) {
    const back=document.createElement('div'); back.className='enair-modal-backdrop';
    back.innerHTML=`<div class="enair-modal"><button class="enair-modal-close">×</button><h3>${title}</h3><p>${subtitle||''}</p><div class="enair-modal-body"></div></div>`;
    back.querySelector('.enair-modal-body').append(body); document.body.append(back);
    const previous=document.activeElement;
    const dialog=back.querySelector('.enair-modal');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label',title);
    const close=()=>{back.remove();previous?.focus();};
    back.querySelector('.enair-modal-close').setAttribute('aria-label','Close');
    back.querySelector('.enair-modal-close').addEventListener('click',close);
    back.addEventListener('click',e=>{if(e.target===back)close()});
    back.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();close();}
      if(e.key==='Tab'){
        const items=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select,a[href],[tabindex="0"]')].filter(el=>el.getClientRects().length);
        const first=items[0],last=items[items.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    });
    back.querySelector('input,select,button')?.focus();return back;
  }

  function renderAuthControl() {
    document.querySelectorAll('.enair-auth-actions').forEach(actions => actions.remove());
    document.querySelectorAll('.sticky-navigation-2,.navigation-2').forEach(navigation => {
      let controls = navigation.querySelector('.enair-header-controls');
      if (!controls) {
        controls = document.createElement('div');
        controls.className = 'enair-header-controls';
        navigation.append(controls);
      }
      const actions = document.createElement('div');
      actions.className = 'enair-auth-actions';
      if (activeUser) {
        const email = document.createElement('span');
        email.className = 'enair-auth-email';
        email.textContent = activeUser.email;
        email.title = activeUser.email;
        const logout = document.createElement('button');
        logout.type = 'button';
        logout.className = 'enair-auth-logout';
        logout.textContent = 'Sign out';
        logout.addEventListener('click', () => {
          localStorage.removeItem(authStorageKey);
          activeUser = null;
          renderAuthControl();
          toast('Signed out');
        });
        actions.append(email, logout);
      } else {
        const login = document.createElement('button');
        login.type = 'button';
        login.className = 'enair-auth-trigger';
        login.setAttribute('aria-label', 'Sign in or register');
        login.addEventListener('click', () => openAuthModal());
        actions.append(login);
      }
      controls.append(actions);
    });
    updateAuthButtonLabels();
  }

  function renderCurrencyControl() {
    if (window.enairLocalizationEnabled) return;
    document.querySelectorAll('.sticky-navigation-2,.navigation-2,.nav').forEach(navigation=>{
      navigation.querySelectorAll('.currency').forEach(oldControl=>oldControl.remove());
      let controls=navigation.querySelector('.enair-header-controls');
      if(!controls){controls=document.createElement('div');controls.className='enair-header-controls';(navigation.querySelector('.nav-actions')||navigation).append(controls);}
      let group=controls.querySelector('.enair-currency-switch');
      if(!group){
        group=document.createElement('div');group.className='enair-switch-group enair-currency-switch';group.setAttribute('aria-label','Display currency');
        [['KZT','₸'],['USD','$']].forEach(([currency,symbol])=>{
          const button=document.createElement('button');button.type='button';button.dataset.currency=currency;button.textContent=`${symbol} ${currency}`;
          button.addEventListener('click',()=>{
            activeCurrency=currency;
            try{localStorage.setItem(CURRENCY_STORAGE_KEY,activeCurrency);}catch(error){console.error('Unable to save selected currency.',error);}
            group.querySelectorAll('button').forEach(item=>{item.classList.toggle('is-active',item.dataset.currency===currency);item.setAttribute('aria-pressed',String(item.dataset.currency===currency));});
            updateCurrencyPrices();window.dispatchEvent(new CustomEvent('enair:currencychange',{detail:{currency:activeCurrency}}));
          });group.append(button);
        });controls.prepend(group);
      }
      group.querySelectorAll('button').forEach(button=>{const active=button.dataset.currency===activeCurrency;button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});
    });
  }
  function renderLanguageControl() {
    if (window.enairLocalizationEnabled) return;
    document.querySelectorAll('.sticky-navigation-2,.navigation-2,.nav').forEach(navigation=>{
      let controls=navigation.querySelector('.enair-header-controls');
      if(!controls){controls=document.createElement('div');controls.className='enair-header-controls';(navigation.querySelector('.nav-actions')||navigation).append(controls);}
      let group=controls.querySelector('.enair-language-switch');
      if(!group){
        group=document.createElement('div');group.className='enair-switch-group enair-language-switch';group.setAttribute('aria-label','Language');
        [['en','EN'],['ru','RU']].forEach(([language,label])=>{
          const button=document.createElement('button');button.type='button';button.dataset.language=language;button.textContent=label;
          button.addEventListener('click',()=>{
            activeLanguage=language;
            try{localStorage.setItem(LANGUAGE_STORAGE_KEY,language);}catch(_){}
            document.cookie=`googtrans=/en/${language};path=/;max-age=31536000;SameSite=Lax`;
            location.reload();
          });group.append(button);
        });controls.prepend(group);
      }
      group.querySelectorAll('button').forEach(button=>{const active=button.dataset.language===activeLanguage;button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});
    });
    if(activeLanguage==='ru'&&!window.google?.translate){
      if(!document.getElementById('enair-translate-host')){const host=document.createElement('div');host.id='enair-translate-host';host.hidden=true;document.body.append(host);}
      window.googleTranslateElementInit=()=>{if(window.google?.translate?.TranslateElement)new window.google.translate.TranslateElement({pageLanguage:'en',includedLanguages:'en,ru',autoDisplay:false},'enair-translate-host');};
      if(!document.getElementById('enair-translate-script')){const script=document.createElement('script');script.id='enair-translate-script';script.src='https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';script.async=true;document.head.append(script);}
    }
  }
  function updateAuthButtonLabels() {
    const compact = window.matchMedia('(max-width: 1100px)').matches;
    document.querySelectorAll('.enair-auth-trigger').forEach(button => {
      button.textContent = compact ? 'Sign in' : 'Sign in / Register';
    });
  }  window.addEventListener('resize', updateAuthButtonLabels);

  function openAuthModal(initialMode = 'login') {
    if (document.querySelector('.enair-auth-backdrop')) return;
    let mode = initialMode;
    const backdrop = document.createElement('div');
    backdrop.className = 'enair-auth-backdrop';
    const dialog = document.createElement('section');
    dialog.className = 'enair-auth-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'enair-auth-title');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'enair-auth-close';
    close.setAttribute('aria-label', 'Close dialog');
    close.textContent = '×';
    const title = document.createElement('h2');
    title.id = 'enair-auth-title';
    const description = document.createElement('p');
    description.className = 'enair-auth-description';
    const tabs = document.createElement('div');
    tabs.className = 'enair-auth-tabs';
    tabs.setAttribute('role', 'tablist');
    const loginTab = document.createElement('button');
    loginTab.type = 'button';
    loginTab.className = 'enair-auth-tab';
    loginTab.textContent = 'Sign in';
    loginTab.setAttribute('role', 'tab');
    const registerTab = document.createElement('button');
    registerTab.type = 'button';
    registerTab.className = 'enair-auth-tab';
    registerTab.textContent = 'Register';
    registerTab.setAttribute('role', 'tab');
    tabs.append(loginTab, registerTab);
    const form = document.createElement('form');
    form.className = 'enair-auth-form';
    const emailLabel = document.createElement('label');
    emailLabel.className = 'enair-auth-field';
    emailLabel.append(document.createTextNode('Email'));
    const emailInput = document.createElement('input');
    emailInput.type = 'email';
    emailInput.name = 'email';
    emailInput.autocomplete = 'email';
    emailInput.required = true;
    emailInput.placeholder = 'name@example.com';
    emailLabel.append(emailInput);
    const passwordLabel = document.createElement('label');
    passwordLabel.className = 'enair-auth-field';
    passwordLabel.append(document.createTextNode('Password'));
    const passwordInput = document.createElement('input');
    passwordInput.type = 'password';
    passwordInput.name = 'password';
    passwordInput.required = true;
    const passwordWrap = document.createElement('div');
    passwordWrap.className = 'experience-password';
    const passwordToggle = document.createElement('button');
    passwordToggle.type = 'button';
    passwordToggle.textContent = 'Show';
    passwordToggle.setAttribute('aria-pressed', 'false');
    passwordToggle.setAttribute('aria-label', 'Show password');
    passwordToggle.addEventListener('click', () => {
      const show = passwordInput.type === 'password';
      passwordInput.type = show ? 'text' : 'password';
      passwordToggle.textContent = show ? 'Hide' : 'Show';
      passwordToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      passwordToggle.setAttribute('aria-pressed', String(show));
    });
    passwordWrap.append(passwordInput, passwordToggle);
    passwordLabel.append(passwordWrap);
    const message = document.createElement('p');
    message.className = 'enair-auth-message';
    message.setAttribute('role', 'status');
    message.setAttribute('aria-live', 'polite');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'enair-auth-submit';
    form.append(emailLabel, passwordLabel, message, submit);
    dialog.append(close, title, description, tabs, form);
    backdrop.append(dialog);
    document.body.append(backdrop);

    const closeModal = (preservePendingAction = false) => {
      if (!preservePendingAction) pendingAuthAction = null;
      document.removeEventListener('keydown', handleEscape);
      backdrop.remove();
    };
    const handleEscape = event => {
      if (event.key === 'Escape') closeModal();
    };
    const setMode = nextMode => {
      mode = nextMode;
      title.textContent = mode === 'login' ? 'Welcome back' : 'Create an account';
      description.textContent = mode === 'login'
        ? 'Sign in to continue your booking.'
        : 'Register to book flights.';
      loginTab.setAttribute('aria-selected', String(mode === 'login'));
      registerTab.setAttribute('aria-selected', String(mode === 'register'));
      passwordInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      submit.textContent = mode === 'login' ? 'Sign in' : 'Create account';
      message.textContent = '';
    };
    close.addEventListener('click', closeModal);
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) closeModal();
    });
    loginTab.addEventListener('click', () => setMode('login'));
    registerTab.addEventListener('click', () => setMode('register'));
    document.addEventListener('keydown', handleEscape);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      submit.disabled = true;
      loginTab.disabled = true;
      registerTab.disabled = true;
      message.textContent = '';
      const requestMode = mode;
      try {
        const response = await fetch(`${API_BASE}/api/${requestMode}`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({email: emailInput.value.trim(), password: passwordInput.value})
        });
        let result;
        try {
          result = await response.json();
        } catch (error) {
          console.error('The eNAir authentication endpoint returned invalid JSON.', error);
          message.textContent = 'The server returned an invalid response. Please try again later.';
          return;
        }
        if (!response.ok) {
          if (response.status >= 500) {
            console.error('eNAir authentication request failed.', result && result.error ? result.error : response.status);
            message.textContent = 'The sign-in service is temporarily unavailable. Please try again later.';
          } else {
            message.textContent = result && result.error ? serverMessage(result.error) : `Request failed (${response.status}).`;
          }
          return;
        }
        if (!result || !result.user || typeof result.user.email !== 'string') {
          message.textContent = 'The server did not return the user details. Please try again later.';
          return;
        }
        activeUser = {id: result.user.id, email: result.user.email};
        try {
          localStorage.setItem(authStorageKey, JSON.stringify(activeUser));
        } catch (error) {
          console.error('Unable to persist the eNAir user session.', error);
          toast('Signed in, but the session could not be saved.');
        }
        closeModal(true);
        renderAuthControl();
        toast(requestMode === 'login' ? 'Signed in' : 'Account created');
        const action = pendingAuthAction;
        pendingAuthAction = null;
        if (action) action();
      } catch (error) {
        console.error('Could not reach the eNAir authentication API.', error);
        message.textContent = 'Could not reach the server. Check that the app is running.';
      } finally {
        submit.disabled = false;
        loginTab.disabled = false;
        registerTab.disabled = false;
      }
    });
    setMode(mode);
    emailInput.focus();
  }

  function requireAuthentication(action) {
    if (activeUser) {
      action();
      return;
    }
    pendingAuthAction = action;
    openAuthModal('login');
  }

  function normalizeDatabaseFlight(flight) {
    const formatTime = value => {
      const match = String(value || '').match(/(?:T|\s)(\d{2}):(\d{2})/);
      if (!match) return String(value || 'Time unavailable');
      const hour = Number(match[1]);
      return `${String(hour % 12 || 12).padStart(2, '0')}:${match[2]} ${hour >= 12 ? 'PM' : 'AM'}`;
    };
    const dateTime = value => {
      const match = String(value || '').match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})$/);
      return match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4]), Number(match[5])) : null;
    };
    const departure = dateTime(flight.departure_time);
    const arrival = dateTime(flight.arrival_time);
    let duration = 'Duration unavailable';
    if (departure && arrival && arrival >= departure) {
      const minutes = Math.round((arrival - departure) / 60000);
      duration = `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    }
    return {
      id: flight.id,
      no: String(flight.flight_number || `Flight ${flight.id}`),
      aircraft: String(flight.aircraft || 'Scheduled flight'),
      from: String(flight.departure_city || 'Origin'),
      to: String(flight.arrival_city || 'Destination'),
      dep: formatTime(flight.departure_time),
      arr: formatTime(flight.arrival_time),
      duration,
      price: Number(flight.price),
      // Остаток мест нужен, чтобы показать «Sold out» и не продать лишнее.
      seats: Number.isFinite(Number(flight.seats_available)) ? Number(flight.seats_available) : undefined
    };
  }

  window.enairSelectDatabaseFlight = flight => {
    const price = flight && Number(flight.price);
    if (!flight || flight.price == null || flight.price === '' || !Number.isFinite(price)) {
      toast('The flight information is invalid.');
      return;
    }
    requireAuthentication(() => {
      state.flight = normalizeDatabaseFlight(flight);
      save();
      go(routes.fare);
    });
  };
  function textButton(text, handler, occurrence=0){bindText(text,handler,occurrence)}

  // Страница персонажей — исследовательский артефакт, на неё не было ссылок.
  // Добавляем пункт в подвал, в колонку Company, клонируя стиль соседних ссылок.
  function addPersonasLink(){
    if(document.querySelector('[data-enair-personas]'))return;
    const heading=findAll('Company')[0];
    if(!heading||!heading.parentElement)return;
    const list=[...heading.parentElement.children].find(child=>child!==heading&&child.children.length>0);
    if(!list||!list.lastElementChild)return;
    const item=list.lastElementChild.cloneNode(true);
    item.textContent='User Personas';
    delete item.dataset.enairBound;
    item.dataset.enairPersonas='1';
    clickable(item,()=>go(routes.personas));
    list.appendChild(item);
  }

  // Ссылка на страницу историй пассажиров: в макете её в навигации не было.
  function addExperiencesLink(){
    if(document.querySelector('[data-enair-experiences]'))return;
    const personasLink=document.querySelector('[data-enair-personas]');
    let list=personasLink?personasLink.parentElement:null;
    if(!list){
      const heading=findAll('Company')[0];
      if(!heading||!heading.parentElement)return;
      list=[...heading.parentElement.children].find(child=>child!==heading&&child.children.length>0);
    }
    if(!list||!list.lastElementChild)return;
    const item=list.lastElementChild.cloneNode(true);
    item.textContent='Experiences';
    delete item.dataset.enairBound;
    item.dataset.enairExperiences='1';
    clickable(item,()=>go(routes.experiences));
    list.appendChild(item);
  }

  function globalNav(){
    const map={Destinations:routes.destinations,'Book Flights':routes.booking,'Our Fleet':routes.fleet,Loyalty:routes.loyalty,'About eNAir':routes.about,'Book Now':routes.booking};
    Object.entries(map).forEach(([t,u])=>findAll(t).slice(0,3).forEach(el=>clickable(clickableTarget(el),()=>go(u))));
    document.querySelectorAll('.brand-3,.logo-group-3,.logo-group-4,.logo-group,.brand').forEach(el=>clickable(el,()=>go(routes.home)));
    const footer={ 'About Us':routes.about,'Fleet Details':routes.fleet,Destinations:routes.destinations,'Loyalty Programs':routes.loyalty,'Contact Support':routes.about,'Help Center':routes.help,'Help':routes.help,'My account':routes.profile,'Create account':routes.signup };
    Object.entries(footer).forEach(([t,u])=>findAll(t).forEach(el=>clickable(clickableTarget(el),()=>go(u))));
    addPersonasLink();
    addExperiencesLink();
    document.querySelectorAll('.nav-links,.nav-links-7').forEach(list=>{
      if(![...list.querySelectorAll('a,div')].some(item=>clean(item.textContent)==='Help')){
        if(list.classList.contains('nav-links-7')){
          const wrap=document.createElement('div');wrap.className='frame-16';
          const item=document.createElement('div');item.className='about-enair-17';item.textContent='Help';
          wrap.append(item);list.append(wrap);clickable(wrap,()=>go(routes.help));
        } else {
          const link=document.createElement('a');link.href=routes.help;link.textContent='Help';list.append(link);
        }
      }
    });
    renderAuthControl();
    renderCurrencyControl();
    renderLanguageControl();
    updateCurrencyPrices();
  }

  function airportPicker(target, onChange = () => {}){
    const wrap=document.createElement('div'); const grid=document.createElement('div'); grid.className='enair-grid';
    airports.forEach(([code,name])=>{const b=document.createElement('button');b.className='enair-choice';b.innerHTML=`<strong>${code}</strong><span>${name}</span>`;b.onclick=()=>{state[target]=code;state[target+'Name']=name;save();close();updateDisplayedRoute();onChange();toast(`${target==='from'?'From':'To'}: ${code}`)};grid.append(b)});
    const back=modal(target==='from'?'Choose departure airport':'Choose destination airport','Select an airport for your search',grid); const close=()=>back.remove();
    back.querySelector('.enair-modal-close').onclick=close; return back;
  }
  function setDepartureDate(value){
    state.departureDate=value;
    if(state.returnDate<value)state.returnDate=dateValue(addDays(new Date(`${value}T00:00:00`),7));
  }
  function datePicker(kind, onChange = () => {}){
    const body=document.createElement('div');
    const current=(kind==='departure'?state.departureDate:state.returnDate);
    body.innerHTML=`<label style="display:block;margin-bottom:14px">${kind==='departure'?'Departure':'Return'} date<br><input id="edate" type="date" value="${current}" min="${dateValue(today)}" style="margin-top:8px;width:100%;box-sizing:border-box;padding:12px;border:1px solid #e2e8f0;border-radius:10px"></label><button id="savedate" style="border:0;background:#0f172a;color:#fff;border-radius:10px;padding:12px 18px">Apply date</button>`;
    const back=modal(`${kind==='departure'?'Departure':'Return'} date`,'Choose a date for your trip',body);
    body.querySelector('#savedate').onclick=()=>{
      const input=body.querySelector('#edate');
      const value=input.value;
      if(!value||!input.checkValidity()){toast('Choose a valid date first');return}
      if(kind==='departure')setDepartureDate(value);
      else {
        if(value<state.departureDate){toast('Return date must follow departure');return}
        state.returnDate=value;
      }
      save();updateDisplayedDates();back.remove();onChange();toast('Date updated');
    };
  }
  function passengerPicker(){
    const body=document.createElement('div'); body.innerHTML=`<div style="display:grid;gap:12px"><label>Adults <input id="ea" type="number" min="1" max="9" value="${state.adults}" style="float:right;width:80px"></label><label>Children <input id="ec" type="number" min="0" max="9" value="${state.children}" style="float:right;width:80px"></label><label>Cabin <select id="eac" style="float:right"><option>Economy</option><option>Premium</option><option>Business</option><option>First</option></select></label><button id="savep" style="margin-top:8px;border:0;background:#0f172a;color:#fff;border-radius:10px;padding:12px">Apply</button></div>`;
    body.querySelector('#eac').value=state.cabin; const back=modal('Passengers & cabin','Choose who is travelling and your cabin',body);
    body.querySelector('#savep').onclick=()=>{state.adults=+body.querySelector('#ea').value||1;state.children=+body.querySelector('#ec').value||0;state.cabin=body.querySelector('#eac').value;save();back.remove();updateDisplayedRoute();toast('Passenger settings updated')};
  }
  function updateDisplayedRoute(){
    const fromText=`${state.from} · ${state.fromName}`, toText=`${state.to} · ${state.toName}`;
    const homeFrom=document.querySelector('.new-york-jfk-32');
    const homeTo=document.querySelector('.london-lhr-39');
    if(homeFrom)homeFrom.textContent=`${state.fromName.split(',')[0]} (${state.from})`;
    if(homeTo)homeTo.textContent=`${state.toName.split(',')[0]} (${state.to})`;
    leafs().forEach(el=>{
      const t=clean(el.textContent);
      if(/^(?:JFK · New York, USA|JFK · New York)$/.test(t))el.textContent=fromText;
      if(/^(?:LHR · London, UK|LHR · London)$/.test(t))el.textContent=toText;
      if(!is('enair-fleet-experience.html') && !/^fleet-/.test(page) && /^(?:[1-9]|1[0-8]) (?:Adults?|Passengers?)(?:\s*[·,].*)?$/i.test(t)){
        const total=state.adults+state.children;
        el.textContent=`${total} ${total===1?'Passenger':'Passengers'} · ${state.cabin}`;
      }
    });
  }
  function updateDisplayedDates(){
    const displayed=leafs().filter(el=>/^(?:[A-Za-z]{3},\s*)?\d{1,2}\s+[A-Za-z]{3},?\s+\d{4}$/.test(clean(el.textContent)));
    [state.departureDate,state.returnDate].forEach((value,index)=>{
      const el=displayed[index];if(!el||!value)return;
      const original=clean(el.textContent);
      const date=new Date(`${value}T00:00:00`);
      const day=date.getDate();
      const month=new Intl.DateTimeFormat('en',{month:'short'}).format(date);
      const weekday=new Intl.DateTimeFormat('en',{weekday:'short'}).format(date);
      const withWeekday=/^[A-Za-z]{3},/.test(original);
      const commaAfterMonth=/^[A-Za-z]{3},/.test(original) ? false : /[A-Za-z]{3},\s+\d{4}$/.test(original);
      el.textContent=`${withWeekday?`${weekday}, `:''}${day} ${month}${commaAfterMonth?',':''} ${date.getFullYear()}`;
    });
  }
  function bindDateFields(){
    leafs().filter(el=>/^(?:[A-Za-z]{3},\s*)?\d{1,2}\s+[A-Za-z]{3},?\s+\d{4}$/.test(clean(el.textContent)))
      .forEach((el,index)=>clickable(el,()=>datePicker(index===0?'departure':'return')));
  }

  function setDestination(name){
    const destination=mapLocations[name];
    if(!destination)return;
    state.to=destination.code;
    state.toName=destination.name;
    save();
    updateDisplayedRoute();
  }
  function homeMap(){
    const map=document.querySelector('.map-illustration-95');
    if(!map)return;
    const instruction=find('Click any destination on the map to explore custom routes');
    if(instruction)instruction.textContent='Choose a hub to see its routes. Drag and zoom the map to explore.';
    const picker=document.createElement('div');picker.className='enair-map-picker';picker.setAttribute('aria-label','Choose an eNAir network hub');
    const wrapper=document.createElement('div');wrapper.className='enair-map-frame';
    const host=document.createElement('div');
    wrapper.append(host);
    // Карта из макета остаётся под слоем SVG: если скрипты почему-то не
    // выполнились, блок всё равно выглядит как карта, а не как пустое поле.
    map.replaceChildren(wrapper,picker);
    const controller=networkMap(host,wrapper,'Interactive map of the eNAir network',mapLocations['New York'],'topright');
    const markChip=name=>picker.querySelectorAll('button').forEach(item=>{
      item.setAttribute('aria-pressed',String(item.textContent===name));
    });
    // Клик по городу прямо на карте подсвечивает соответствующий чип.
    controller.onSelect=(name,city)=>{controller.flyTo(city);markChip(name);};
    Object.keys(mapLocations).slice(0,6).forEach((name,index)=>{
      const button=document.createElement('button');button.type='button';button.className='enair-map-city';button.textContent=name;
      button.setAttribute('aria-pressed',String(index===0));
      button.addEventListener('click',()=>{
        controller.flyTo(mapLocations[name]);
        markChip(name);
      });
      picker.append(button);
    });
  }
  function addPopularDestinationCards(){
    const track=document.querySelector('.frame-129');
    if(!track||track.querySelector('.home-destination-card'))return;
    const destinations=[
      {city:'Rome',country:'Italy',fare:'$420',image:'images/9134a0cea18f0b0e423a89ff57c3ce28b6d7f591.jpg'},
      {city:'Kyoto',country:'Japan',fare:'$650',image:'images/a22cfbb76932af50c4f91e0b1590bbed057d9cf0.jpg'},
      {city:'Singapore',country:'Singapore',fare:'$710',image:'images/43fef7c1149e5fbd383aefd82f9967f3f38b1495.jpg'},
      {city:'Barcelona',country:'Spain',fare:'$440',image:'images/8e5213b1360978f7e11e35e857922cdc1d5ee45c.jpg'}
    ];
    destinations.forEach(destination=>{
      const card=document.createElement('article');card.className='home-destination-card enair-card-hover';
      const image=document.createElement('div');image.className='home-destination-image';image.style.backgroundImage=`url("${destination.image}")`;
      const details=document.createElement('div');details.className='home-destination-details';
      const title=document.createElement('div');title.className='home-destination-city';title.textContent=destination.city;
      const country=document.createElement('div');country.className='home-destination-country';country.textContent=destination.country;
      const heading=document.createElement('div');heading.append(title,country);
      const footer=document.createElement('div');footer.className='home-destination-bottom';
      const fare=document.createElement('div');fare.className='home-destination-fare';fare.textContent=destination.fare;
      const explore=document.createElement('button');explore.type='button';explore.className='home-destination-explore';explore.textContent='Explore';
      footer.append(fare,explore);details.append(heading,footer);card.append(image,details);track.append(card);
    });
  }
  function bindPopularDestinationCarousel(){
    const track=document.querySelector('.frame-129');
    const previous=document.querySelector('.frame-123');
    const next=document.querySelector('.frame-126');
    if(!track||!previous||!next)return;
    const update=()=>{
      const max=track.scrollWidth-track.clientWidth;
      previous.classList.toggle('enair-carousel-disabled',track.scrollLeft<=2);
      next.classList.toggle('enair-carousel-disabled',track.scrollLeft>=max-2);
      previous.setAttribute('aria-disabled',String(track.scrollLeft<=2));
      next.setAttribute('aria-disabled',String(track.scrollLeft>=max-2));
    };
    const move=direction=>{
      track.scrollBy({left:direction*Math.max(240,track.clientWidth*.85),behavior:'smooth'});
      window.setTimeout(update,350);
    };
    previous.setAttribute('aria-label','Previous destinations');next.setAttribute('aria-label','More destinations');
    previous.classList.add('enair-carousel-arrow');next.classList.add('enair-carousel-arrow');
    clickable(previous,()=>move(-1));clickable(next,()=>move(1));
    track.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);update();
    track.querySelectorAll('.explore-141,.explore-155,.explore-169,.explore-183,.home-destination-explore').forEach(button=>{
      clickable(clickableTarget(button),()=>{
        const card=button.closest('.frame-130,.frame-144,.frame-158,.frame-172,.home-destination-card');
        const title=card?.querySelector('.home-destination-city,.paris-134,.bali-148,.reykjavik-162,.cape-town-176')?.textContent.trim();
        if(title)setDestination(title);
        go(routes.search);
      });
    });
  }

  function homePage(){
    try { homeMap(); } catch (error) { console.error('Unable to start the map.', error); }
    try { addPopularDestinationCards(); } catch (error) { console.error(error); }
    try { bindPopularDestinationCarousel(); } catch (error) { console.error(error); }
    const from=document.querySelector('.frame-27')||find('New York (JFK)');
    const to=document.querySelector('.frame-34')||find('London (LHR)');
    const depField=document.querySelector('.frame-41');
    const pax=document.querySelector('.frame-48')||find('2 Adults, Economy')||find('2 Adults · Economy')||find('2 Adults · Economy Flex')||find('2 Adults');
    clickable(from,()=>airportPicker('from'));
    clickable(to,()=>airportPicker('to'));
    if(depField)clickable(depField,()=>datePicker('departure'));
    clickable(pax,passengerPicker);
    updateDisplayedDates(); bindDateFields();
    bindText('Search',()=>{save();go(routes.search)});
    bindText('Join eNAir Rewards',()=>go(routes.loyalty));
    document.querySelectorAll('.frame-129 .explore-141,.frame-129 .explore-155,.frame-129 .explore-169,.frame-129 .explore-183,.home-destination-explore').forEach((el,i)=>{
      if(el.dataset.enairBound)return;
      const card=el.closest('.frame-130,.frame-144,.frame-158,.frame-172,.home-destination-card');
      const city=card?.querySelector('.home-destination-city,.paris-134,.bali-148,.reykjavik-162,.cape-town-176')?.textContent.trim();
      clickable(clickableTarget(el),()=>{if(city)setDestination(city);go(routes.search)});
    });
    updateDisplayedRoute();
  }

  function bookingPage(){
    const searchButton=document.querySelector('.search-flights-30');
    if(searchButton)clickable(searchButton,()=>go(routes.search));
    const from=find('JFK · New York, USA')||find('JFK · New York'); const to=find('LHR · London, UK')||find('LHR · London'); const pax=find('2 Adults · Economy')||find('2 Adults · Economy Flex')||find('2 Adults');
    clickable(from,()=>airportPicker('from')); clickable(to,()=>airportPicker('to')); clickable(pax,passengerPicker);
    document.querySelectorAll('[class*="arrow-left-right"],[class*="arrow-up-down"]').forEach(el=>clickable(el,()=>{[state.from,state.to]=[state.to,state.from];[state.fromName,state.toName]=[state.toName,state.fromName];save();updateDisplayedRoute();toast('Departure and destination swapped')}));
    updateDisplayedDates(); bindDateFields();
    const tripOptions=[['Round-trip','.frame-52'],['One-way','.frame-54']];
    const cabinOptions=[['Economy','.frame-57'],['Premium','.frame-59'],['Business','.frame-61'],['First','.frame-63']];
    const updateBookingOptions=()=>{
      tripOptions.forEach(([name,selector])=>{
        const option=document.querySelector(selector);
        if(option){const active=state.trip===name;option.classList.toggle('enair-option-selected',active);option.setAttribute('aria-pressed',String(active));}
      });
      cabinOptions.forEach(([name,selector])=>{
        const option=document.querySelector(selector);
        if(option){const active=state.cabin===name;option.classList.toggle('enair-option-selected',active);option.setAttribute('aria-pressed',String(active));}
      });
      const returnDate=document.querySelector('.frame-78');
      if(returnDate)returnDate.hidden=state.trip==='One-way';
    };
    tripOptions.forEach(([name,selector])=>{
      const option=document.querySelector(selector);
      if(option)clickable(option,()=>{state.trip=name;save();updateBookingOptions();toast(`${name} selected`);});
    });
    cabinOptions.forEach(([name,selector])=>{
      const option=document.querySelector(selector);
      if(option)clickable(option,()=>{state.cabin=name;save();updateBookingOptions();toast(`${name} selected`);});
    });
    updateBookingOptions();
    const flightButtons=['.frame-114','.frame-145','.frame-176'];
    flightButtons.forEach((selector,index)=>{
      const button=document.querySelector(selector);
      if(!button)return;
      button.setAttribute('aria-pressed','false');
      clickable(button,()=>go(routes.search));
    });
    const fareCards=[
      ['Lite','.frame-214','.frame-236 .select-lite-237'],
      ['Flex','.frame-238','.frame-260 .select-flex-261'],
      ['Business','.frame-262','.frame-284 .select-business-285']
    ];
    let selectedFare=state.fareChosen?state.fare:'';
    const continueButton=document.createElement('button');
    continueButton.type='button';
    continueButton.className='enair-fare-continue';
    continueButton.textContent='Choose a fare to continue';
    continueButton.disabled=true;
    continueButton.addEventListener('click',()=>{
      if(!selectedFare)return;
      save();
      go(routes.passengers);
    });
    document.querySelector('.frame-213')?.after(continueButton);
    const updateFareSelection=()=>{
      fareCards.forEach(([fare,selector,buttonSelector])=>{
        const card=document.querySelector(selector);
        if(!card)return;
        const active=selectedFare===fare;
        card.classList.toggle('enair-fare-selected',active);
        card.setAttribute('aria-pressed',String(active));
        const action=card.querySelector(buttonSelector);
        if(action)action.textContent=active?'Selected':'Select';
      });
      continueButton.disabled=!selectedFare;
      continueButton.textContent=selectedFare?`Continue with ${selectedFare} fare`:'Choose a fare to continue';
    };
    fareCards.forEach(([fare,selector])=>{
      const card=document.querySelector(selector);
      if(card)clickable(card,()=>{
        selectedFare=fare;
        state.fare=fare;
        state.fareChosen=true;
        save();
        updateFareSelection();
      });
    });
    updateFareSelection();
    const configure=document.querySelector('.configure-flight-288');
    if(configure)clickable(configure,()=>{
      document.querySelector('.airplane-cross-section-290')?.scrollIntoView({behavior:'auto',block:'center'});
      toast(state.selectedSeat?`Seat ${state.selectedSeat} is selected`:'Choose an available seat to configure this flight');
    });
    const seatMap=document.querySelector('.frame-304');
    if(seatMap){
      seatMap.querySelectorAll('[class^="rectangle-"]').forEach((seat,index)=>{
        const originalColor=getComputedStyle(seat).backgroundColor;
        const unavailable=originalColor==='rgb(226, 232, 240)';
        const rowLabel=seat.parentElement.querySelector('[class^="row-"]');
        const rowNumber=rowLabel?.textContent.match(/\d+/)?.[0]||'1';
        const seatIndex=[...seat.parentElement.querySelectorAll('[class^="rectangle-"]')].indexOf(seat);
        const seatId=`${rowNumber}${String.fromCharCode(65+seatIndex)}`;
        seat.setAttribute('role','button');
        seat.setAttribute('aria-label',unavailable?`Seat ${seatId}, occupied`:`Seat ${seatId}, available`);
        seat.setAttribute('aria-pressed','false');
        if(unavailable){
          seat.setAttribute('aria-disabled','true');
          if(state.selectedSeat===seatId){state.selectedSeat='';save();}
          return;
        }
        if(originalColor==='rgb(6, 182, 212)')seat.style.backgroundColor='#cbd5e1';
        if(state.selectedSeat===seatId){
          seat.classList.add('enair-seat-selected');
          seat.setAttribute('aria-pressed','true');
          seat.setAttribute('aria-label',`Seat ${seatId}, selected`);
        }
        clickable(seat,()=>{
          seatMap.querySelectorAll('[aria-pressed="true"]').forEach(selected=>{
            selected.classList.remove('enair-seat-selected');
            selected.setAttribute('aria-pressed','false');
            selected.setAttribute('aria-label',`Seat ${selected.dataset.seatId}, available`);
          });
          if(state.selectedSeat===seatId){
            state.selectedSeat='';
            seat.setAttribute('aria-label',`Seat ${seatId}, available`);
            toast('Seat selection cleared');
          }else{
            state.selectedSeat=seatId;
            seat.dataset.seatId=seatId;
            seat.classList.add('enair-seat-selected');
            seat.setAttribute('aria-pressed','true');
            seat.setAttribute('aria-label',`Seat ${seatId}, selected`);
            toast(`Seat ${seatId} selected`);
          }
          save();
        });
        seat.dataset.seatId=seatId;
      });
    }
    updateDisplayedRoute();
  }

  function destinationCard(el){
    let n=el; for(let i=0;i<8&&n;i++,n=n.parentElement){ if(n.querySelector && n.querySelector('[class^="rectangle-"]')) return n; } return null;
  }
  function destinationsPage(){
    const imageMap={
      'Rome':'images/9134a0cea18f0b0e423a89ff57c3ce28b6d7f591.jpg','Kyoto':'images/a22cfbb76932af50c4f91e0b1590bbed057d9cf0.jpg','New York':'images/61cb408922fc1a437c78374d6412f9ba8ec7b287.jpg','Sydney':'images/79af2a35c0154e8b361f34a4475f13194c5270c9.jpg','Barcelona':'images/8e5213b1360978f7e11e35e857922cdc1d5ee45c.jpg','Singapore':'images/43fef7c1149e5fbd383aefd82f9967f3f38b1495.jpg','Rio de Janeiro':'images/f4771602086106f3a210ef7b4894d6c7d181e915.jpg','Auckland':'images/622f3a0f01074858135b882a69a8aaa73aa57aec.jpg'
    };
    const meta={Rome:'Cultural',Kyoto:'Cultural','New York':'City',Singapore:'City',Sydney:'Beach','Rio de Janeiro':'Beach',Auckland:'Adventure',Barcelona:'Cultural'};
    const region={Rome:'Europe',Kyoto:'Asia','New York':'Americas',Singapore:'Asia',Sydney:'Oceania','Rio de Janeiro':'Americas',Auckland:'Oceania',Barcelona:'Europe'};
    const cards=[];
    Object.entries(imageMap).forEach(([city,img])=>{
      const label=find(city); if(!label)return; const card=destinationCard(label); if(!card)return;
      const rect=card.querySelector('[class^="rectangle-"]'); if(rect){rect.style.backgroundImage=`url("${img}")`;rect.style.backgroundSize='cover';rect.style.backgroundPosition='center';}
      card.classList.add('enair-card-hover'); cards.push({el:card,city,type:meta[city],region:region[city],image:img,location:mapLocations[city]});
    });
    let activeType='All';let activeRegion='All Regions';
    const categoryButtons=[
      ['All','.frame-33'],['Beach','.frame-35'],['City','.frame-37'],['Adventure','.frame-39'],['Cultural','.frame-41']
    ].map(([type,selector])=>({type,el:document.querySelector(selector)})).filter(button=>button.el);
    const updateFilterState=()=>{
      categoryButtons.forEach(({type,el})=>el.setAttribute('aria-pressed',String(type===activeType)));
      const regionButton=document.querySelector('.frame-26');
      if(regionButton){regionButton.setAttribute('aria-haspopup','dialog');regionButton.setAttribute('aria-expanded','false');}
      const label=document.querySelector('.all-regions-29');
      if(label)label.textContent=activeRegion;
    };
    updateFilterState();
    const applyFilter=(type=activeType,reg=activeRegion)=>{
      activeType=type;activeRegion=reg;
      cards.forEach(x=>x.el.classList.toggle('enair-filter-hidden',(type!=='All'&&x.type!==type)||(reg!=='All Regions'&&x.region!==reg)));
      updateFilterState();
      toast((type==='All'&&reg==='All Regions')?'Showing all destinations':`${type==='All'?'All':type} · ${reg}`);
    };
    categoryButtons.forEach(({type,el})=>clickable(el,()=>applyFilter(type,activeRegion)));
    const regionEl=document.querySelector('.frame-26');
    if(regionEl) clickable(regionEl,()=>{
      const body=document.createElement('div');body.className='enair-grid';
      ['All Regions','Europe','Asia','Americas','Oceania'].forEach(reg=>{
        const button=document.createElement('button');button.type='button';button.className='enair-choice';
        const count=reg==='All Regions'?cards.length:cards.filter(card=>card.region===reg).length;
        const strong=document.createElement('strong');strong.textContent=reg;
        const caption=document.createElement('span');caption.textContent=`${count} ${count===1?'destination':'destinations'}`;
        button.append(strong,caption);
        button.addEventListener('click',()=>{
          applyFilter(activeType,reg);
          regionEl.setAttribute('aria-expanded','false');
          back.remove();
        });
        body.append(button);
      });
      const back=modal('Choose a region','Filter the global hubs by region',body);
      regionEl.setAttribute('aria-expanded','true');
    });
    const mapContainer=document.querySelector('.interactive-visual-map-44');
    const mapLayer=document.querySelector('.frame-45');
    const mapCard=document.querySelector('.hover-tooltip-card-47');
    const mapHeading=document.querySelector('.tokyo-japan-51');
    const mapCaption=document.querySelector('.direct-route-via-hydrogen-fl-52');
    const mapImage=document.querySelector('.rectangle-48');
    const mapWrapper=document.createElement('div');mapWrapper.className='detailed-high-tech-map-46';
    const mapHost=document.createElement('div');mapWrapper.append(mapHost);
    if(mapLayer)mapLayer.replaceChildren(mapWrapper);
    const mapController=networkMap(mapHost,mapWrapper,'Interactive map centered on Tokyo, Japan',mapLocations.Tokyo,'bottomleft');
    const mapPicker=document.createElement('div');mapPicker.className='enair-destination-map-picker';mapPicker.setAttribute('aria-label','Choose a destination to locate on the map');
    if(mapContainer)mapContainer.append(mapPicker);
    const selectMapCity=city=>{
      const card=cards.find(item=>item.city===city);
      if(!card?.location)return;
      mapController.flyTo(card.location);
      if(mapHeading)mapHeading.textContent=card.location.name;
      if(mapCaption)mapCaption.textContent=`${card.location.code} airport · Pan and zoom to explore`;
      if(mapImage)mapImage.style.backgroundImage=`url("${card.image}")`;
      if(mapCard)mapCard.setAttribute('aria-label',`Map selection: ${card.location.name}`);
      mapPicker.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.city===city)));
      cards.forEach(item=>item.el.classList.toggle('enair-map-active-card',item.city===city));
    };
    // Клик по городу на самой карте: если для него есть карточка — выбираем её,
    // иначе просто летим к точке и показываем её в подписи.
    mapController.onSelect=(name,city)=>{
      if(cards.some(item=>item.city===name)){selectMapCity(name);return;}
      mapController.flyTo(city);
      if(mapHeading)mapHeading.textContent=city.name;
      if(mapCaption)mapCaption.textContent=`${city.code} airport · Pan and zoom to explore`;
      mapPicker.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed','false'));
      cards.forEach(item=>item.el.classList.remove('enair-map-active-card'));
    };
    cards.forEach(({city,location})=>{
      if(!location)return;
      const button=document.createElement('button');button.type='button';button.className='enair-destination-map-city';button.textContent=city;button.dataset.city=city;button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>selectMapCity(city));mapPicker.append(button);
      const label=cards.find(item=>item.city===city)?.el.querySelector('[class^="rome-"],[class^="kyoto-"],[class^="new-york-"],[class^="sydney-"],[class^="barcelona-"],[class^="singapore-"],[class^="rio-de-janeiro-"],[class^="auckland-"]');
      if(label){label.title=`Show ${location.name} on the map`;clickable(label,()=>selectMapCity(city));}
    });
    selectMapCity('Kyoto');
    findAll('View Flights').forEach(el=>clickable(clickableTarget(el),()=>{
      const card=destinationCard(el);const city=cards.find(item=>item.el===card)?.city;
      if(city)setDestination(city);
      go(routes.search);
    }));
    findAll('Explore Curated Plan').forEach(el=>clickable(clickableTarget(el),()=>{
      const card=el.closest('.frame-169,.frame-177,.frame-185');
      const text=clean(card?.textContent||'');
      const route=text.includes('Iceland')?routes.curatedIceland:text.includes('Vietnam')?routes.curatedAsia:routes.curatedGreece;
      go(route);
    }));
    const hub=find('Explore Global Hubs');if(hub)clickable(hub,()=>document.querySelector('.destination-grid-section-57')?.scrollIntoView({behavior:'smooth'}));
    const mapBook=document.querySelector('.frame-55');
    if(mapBook)clickable(mapBook,()=>{setDestination('Kyoto');go(routes.search)});
    bindText('Book Now',()=>go(routes.booking));
  }

  // «New York, USA» -> «new york»: так города из базы сравниваются с маршрутом.
  const cityKey = label => String(label || '').split(',')[0].trim().toLowerCase();
  const matchesRoute = flight => cityKey(flight.departure_city)===cityKey(state.fromName)
    && cityKey(flight.arrival_city)===cityKey(state.toName);
  const departureDay = flight => {
    const match=String(flight.departure_time||'').match(/^(\d{2})\.(\d{2})\.(\d{4})\s/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
  };
  const upcomingFlightDays = flights => [...new Set(flights.filter(flight=>flight.seats_available>0)
    .map(departureDay).filter(date=>date>=dateValue(today)))];
  const displayDate = value => new Intl.DateTimeFormat('en',{weekday:'short',day:'numeric',month:'short',year:'numeric'})
    .format(new Date(`${value}T00:00:00`));

  // Перерисовка карточки рейса данными из базы: номер, время, цена и остаток мест.
  function paintFlightRow(row, offer) {
    if (!row || !offer) return;
    const number = row.querySelector('[class^="number-"]');
    if (number) number.textContent = offer.no;
    const aircraftLabels = [...row.querySelectorAll('[class^="aircraft-"]')];
    const aircraft = aircraftLabels[aircraftLabels.length - 1];
    if (aircraft) aircraft.textContent = offer.aircraft;
    const departure = row.querySelector('[class^="departure-"]');
    if (departure) departure.textContent = offer.dep;
    const arrival = row.querySelector('[class^="arrival-"]');
    if (arrival) arrival.textContent = offer.arr;
    const duration = row.querySelector('[class^="time-"]');
    const seats = Number(offer.seats);
    if (duration) duration.textContent = `${offer.duration} · NON-STOP`;
    const price = row.querySelector('[class^="price-"]');
    if (price) {
      price.dataset.priceKzt = String(Math.round(Number(offer.price) || 0));
      price.dataset.priceHint = seats <= 0
        ? 'Sold out'
        : `${seats} seat${seats === 1 ? '' : 's'} left`;
    }
    row.classList.toggle('enair-flight-soldout', seats <= 0);
    row.setAttribute('aria-disabled', String(seats <= 0));
    updateCurrencyPrices(row);
  }

  function searchPage(){
    const results=document.querySelector('.results-60');
    const templates=[...results.querySelectorAll('[class^="flight-option-"]')];
    const status=document.createElement('p');
    status.setAttribute('role','status');
    const alternatives=document.createElement('div');
    alternatives.className='enair-grid';
    results.replaceChildren(results.firstElementChild,status,alternatives);
    const meta=document.createElement('p');meta.className='experience-results-meta';results.firstElementChild.after(meta);
    const toolbar=document.createElement('label');toolbar.className='experience-sort';
    toolbar.append('Sort flights');
    const sort=document.createElement('select');sort.setAttribute('aria-label','Sort flights');
    [['departure','Departure time'],['price','Lowest price'],['seats','Most available seats']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;sort.append(option);});
    toolbar.append(sort);results.insertBefore(toolbar,status);
    sort.addEventListener('change',()=>renderSearch());
    const skeleton=document.createElement('div');skeleton.setAttribute('aria-hidden','true');
    skeleton.innerHTML='<div class="experience-skeleton"></div><div class="experience-skeleton"></div><div class="experience-skeleton"></div>';
    results.append(skeleton);results.setAttribute('aria-busy','true');
    const origin=document.querySelector('.value-50');
    const destination=document.querySelector('.value-53');
    const cabin=document.querySelector('.cabin-46');
    const departure=document.querySelector('.value-56');
    const backDate=document.querySelector('.value-59');
    const tripOptions=[['Round-trip','.selected-42'],['One-way','.option-44']];
    let schedule=null;
    function renderSearch(){
      origin.textContent=`${state.from} · ${state.fromName}`;
      destination.textContent=`${state.to} · ${state.toName}`;
      departure.textContent=displayDate(state.departureDate);
      backDate.textContent=displayDate(state.returnDate);
      backDate.parentElement.classList.toggle('enair-filter-hidden',state.trip==='One-way');
      tripOptions.forEach(([name,selector])=>{
        const option=document.querySelector(selector);
        option.classList.toggle('is-active',state.trip===name);
        option.setAttribute('aria-pressed',String(state.trip===name));
      });
      alternatives.replaceChildren();
      results.querySelectorAll('[class^="flight-option-"]').forEach(row=>row.remove());
      if(!schedule)return;
      const matching=schedule.filter(matchesRoute);
      const offers=matching.filter(flight=>departureDay(flight)===state.departureDate);
      offers.sort((a,b)=>sort.value==='price'?Number(a.price)-Number(b.price):sort.value==='seats'?Number(b.seats_available)-Number(a.seats_available):String(a.departure_time).localeCompare(String(b.departure_time)));
      status.textContent=offers.length ? '' : 'No flights for this route on the selected departure date.';
      status.classList.toggle('experience-empty',!offers.length);
      const count=document.createElement('strong');
      count.textContent=offers.length?`${offers.length} flight${offers.length===1?'':'s'}`:'No flights';
      const where=document.createElement('span');where.textContent=` · ${state.fromName} → ${state.toName}`;
      const note=document.createElement('span');note.className='experience-meta-note';note.textContent='Per passenger · before taxes';note.hidden=offers.length===0;
      meta.replaceChildren(count,where,note);
      toolbar.hidden=offers.length<2;
      if(!offers.length){
        upcomingFlightDays(matching).forEach(date=>{
          const button=document.createElement('button');
          button.type='button';button.className='enair-choice';
          button.textContent=displayDate(date);
          button.addEventListener('click',()=>{setDepartureDate(date);save();renderSearch();});
          alternatives.append(button);
        });
      }
      offers.map(normalizeDatabaseFlight).forEach((offer,index)=>{
        const row=templates[index%templates.length].cloneNode(true);
        row.classList.add('enair-card-hover');
        paintFlightRow(row,offer);
        const info=document.createElement('button');info.type='button';info.className='experience-flight-info';info.textContent='Flight details';
        info.addEventListener('keydown',event=>event.stopPropagation());
        info.addEventListener('click',event=>{
          event.stopPropagation();
          const body=document.createElement('div');
          [[`${offer.from} → ${offer.to}`,`${offer.dep} — ${offer.arr}`],['Aircraft',offer.aircraft],['Duration',offer.duration],['Available seats',String(offer.seats)]].forEach(([label,value])=>{
            const line=document.createElement('p');const heading=document.createElement('strong');heading.textContent=label;line.append(heading,document.createElement('br'),document.createTextNode(value));body.append(line);
          });
          modal(offer.no,'Flight details',body);
        });
        row.querySelector('[class^="duration-"]')?.append(info);
        if(offer.id&&offer.seats>0){
          clickable(row,()=>requireAuthentication(()=>{
            state.flight=offer;state.seats=[];save();go(routes.fare);
          }));
        }else{
          const select=row.querySelector('[class^="select-"]');
          if(select)select.textContent='Sold out';
        }
        results.append(row);
      });
    }

    clickable(origin,()=>airportPicker('from',renderSearch));
    clickable(destination,()=>airportPicker('to',renderSearch));
    clickable(departure,()=>datePicker('departure',renderSearch));
    clickable(backDate,()=>datePicker('return',renderSearch));
    clickable(cabin,passengerPicker);
    tripOptions.forEach(([name,selector])=>clickable(document.querySelector(selector),()=>{
      state.trip=name;save();renderSearch();
    }));
    status.textContent='Loading flights…';
    renderSearch();
    fetchFlightsFromApi().then(list=>{
      skeleton.remove();results.setAttribute('aria-busy','false');
      schedule=list;
      renderSearch();
    }).catch(()=>{
      skeleton.remove();results.setAttribute('aria-busy','false');
      status.textContent='Flight availability could not be loaded. Reload the page to try again.';status.classList.add('experience-empty');
      const retry=document.createElement('button');retry.type='button';retry.className='enair-choice';retry.textContent='Try again';retry.onclick=()=>location.reload();alternatives.append(retry);
    });
  }

  function mobileSearchPage(){
    const list=document.querySelector('.m-list');
    const template=list.firstElementChild;
    const dates=document.querySelector('.m-dates');
    const status=document.createElement('p');
    status.setAttribute('role','status');
    const [nonStop,sort,chooseDate]=document.querySelectorAll('.m-filters .chip');
    nonStop.disabled=true;
    chooseDate.textContent='Change date';
    const [header,summary,routeInfo,bottom]=['.m-top h1','.m-route .pair','.m-route small','.m-bar .info']
      .map(selector=>document.querySelector(selector));
    let schedule=null, byPrice=false;
    list.replaceChildren(status);

    function render(){
      header.textContent=summary.textContent=`${state.from} → ${state.to}`;
      routeInfo.textContent=`${displayDate(state.departureDate)} · ${Number(state.adults)+Number(state.children)} passengers · ${state.cabin}`;
      bottom.textContent=routeInfo.textContent;
      list.replaceChildren(status);dates.replaceChildren();
      if(!schedule)return;
      const matching=schedule.filter(matchesRoute);
      upcomingFlightDays(matching).forEach(date=>{
        const option=document.createElement('button');
        option.type='button';option.className='m-date';
        option.classList.toggle('is-on',date===state.departureDate);
        option.setAttribute('aria-pressed',String(date===state.departureDate));
        option.textContent=displayDate(date);
        option.addEventListener('click',()=>{setDepartureDate(date);save();render();});
        dates.append(option);
      });
      const found=matching.filter(flight=>departureDay(flight)===state.departureDate);
      if(byPrice)found.sort((a,b)=>Number(a.price)-Number(b.price));
      status.textContent=found.length?'':'No flights for this route on the selected departure date.';
      found.forEach(flight=>{
        const offer=normalizeDatabaseFlight(flight);
        const card=template.cloneNode(true);
        const [number,duration]=card.querySelectorAll('.top span');
        const [departure,arrival]=card.querySelectorAll('.times b');
        number.textContent=`${offer.no} · ${offer.aircraft}`;
        duration.textContent=`${offer.duration} · non-stop`;
        departure.textContent=offer.dep;arrival.textContent=offer.arr;
        card.querySelector('.small.muted').textContent=`${offer.from} → ${offer.to}`;
        const price=card.querySelector('.price');price.dataset.priceKzt=String(offer.price);
        price.firstChild.textContent=formatPriceKzt(offer.price);
        const select=card.querySelector('.bottom a');
        if(offer.seats>0)clickable(select,()=>window.enairSelectDatabaseFlight(flight));
        else {
          select.removeAttribute('href');select.setAttribute('aria-disabled','true');
          select.textContent='Sold out';card.classList.add('sold');
        }
        list.append(card);
      });
    }
    const change=()=>datePicker('departure',render);
    clickable(document.querySelector('.m-top button'),change);
    clickable(chooseDate,change);
    clickable(sort,()=>{
      byPrice=!byPrice;
      sort.textContent=byPrice?'Sort · Price':'Sort · Time';
      sort.setAttribute('aria-pressed',String(byPrice));render();
    });
    status.textContent='Loading flights…';
    render();
    fetchFlightsFromApi().then(flights=>{schedule=flights;render();}).catch(()=>{
      status.textContent='Flight availability could not be loaded. Reload the page to try again.';status.classList.add('experience-empty');
    });
  }

  function farePage(){
    const flight=state.flight;
    if(!flight?.id){toast('Choose an available flight from search results first.');go(routes.search);return;}
    const route=document.querySelector('.flight-41');
    const details=document.querySelector('.details-42');
    const fareSummary=document.querySelector('.tier-44');
    const priceSummary=document.querySelector('.price-45');
    if(route)route.textContent=`${flight.from} ${flight.dep} → ${flight.to} ${flight.arr}`;
    if(details)details.textContent=`${flight.no} · ${flight.aircraft} · ${flight.duration} · Non-stop`;
    if(fareSummary)fareSummary.textContent=`${state.cabin} ${state.fare} · ${state.adults} adult${state.adults===1?'':'s'}`;
    if(priceSummary)priceSummary.dataset.priceKzt=String(currentTotal());
    updateCurrencyPrices();
    document.body.classList.add('experience-fare');
    const cards=[...document.querySelectorAll('.fare-tiers-46 > div')];
    const tiers=['Lite','Flex','Business'];
    cards.forEach(card=>{const caption=document.createElement('small');caption.className='experience-per-person';caption.textContent='Per passenger · before taxes';card.querySelector('[class^="price-"]').after(caption);});
    let chosen=state.fareChosen?state.fare:null;
    const actions=document.createElement('div');actions.className='experience-fare-actions';
    const note=document.createElement('span');note.textContent='Compare your options. Total includes all passengers and taxes.';
    const next=document.createElement('button');next.type='button';next.className='enair-fare-continue';next.textContent='Continue to passengers';
    next.onclick=()=>{if(chosen)go(routes.passengers);};actions.append(note,next);document.querySelector('.fare-tiers-46').after(actions);
    function update(){
      cards.forEach((card,i)=>{
        const active=chosen===tiers[i];card.setAttribute('aria-pressed',String(active));
        card.querySelector('[class^="button-"] > div').textContent=active?'Selected':'Choose fare';
        const price=card.querySelector('[class^="price-"]');
        price.dataset.priceKzt=String(Math.round(Number(flight.price)+[0,70,260][i]*KZT_PER_USD));
      });
      next.disabled=!chosen;
      fareSummary.textContent=chosen?`${state.cabin} ${chosen} · ${state.adults} passengers`:'Choose your fare';
      priceSummary.hidden=!chosen;
      priceSummary.dataset.priceKzt=String(currentTotal());updateCurrencyPrices();
      priceSummary.classList.remove('experience-total-flash');void priceSummary.offsetWidth;priceSummary.classList.add('experience-total-flash');
    }
    cards.forEach((card,i)=>{card.classList.add('enair-card-hover');card.setAttribute('aria-label',tiers[i]+' fare');clickable(card,()=>{chosen=state.fare=tiers[i];state.fareChosen=true;save();update();});});
    update();
  }

  function makeEditableValues(){
    document.querySelectorAll('[class^="field-"] > [class^="value-"]').forEach((el,index)=>{
      if(el.querySelector('input'))return;
      const label=el.parentElement.querySelector('[class^="label-"]');
      if(!label)return;
      const caption=clean(label.textContent);el.parentElement.dataset.fieldLabel=caption.toLowerCase();
      // Seats and meal are chosen elsewhere; they stay informational.
      if(/^(seats|meal)$/i.test(caption.trim()))return;
      const input=document.createElement('input');input.className='enair-value-input';input.value=clean(el.textContent);input.setAttribute('aria-label',caption);
      if(/email/i.test(caption)){input.type='email';input.autocomplete='email';}
      else if(/phone/i.test(caption)){input.type='tel';input.autocomplete='tel';}
      else if(/first name/i.test(caption))input.autocomplete='given-name';
      else if(/last name/i.test(caption))input.autocomplete='family-name';
      if(is('booking-passengers.html')){
        const saved=state.passengerFields||{};if(Object.hasOwn(saved,index))input.value=saved[index];
        input.addEventListener('input',()=>{state.passengerFields={...state.passengerFields,[index]:input.value};save();input.removeAttribute('aria-invalid');el.parentElement.querySelector('.experience-field-error')?.remove();});
      }
      el.replaceChildren(input);el.style.cssText='width:100%;height:auto;white-space:normal';el.parentElement.style.height='auto';
    });
  }
  function currentPriceBreakdown(){
    const storedPrice=Number(state.flight&&state.flight.price);
    const base=Number.isFinite(storedPrice)&&storedPrice>0?storedPrice:244510;
    const passengers=Math.max(1,(Number(state.adults)||1)+(Number(state.children)||0));
    const fareSurchargeUsd={Lite:0,Flex:70,Business:260,First:520}[state.fare] ?? 70;
    const flights=Math.round(base*passengers);
    const seatSelection=Math.max(0,(state.seats||[]).length)*12250;
    const fare=Math.round(fareSurchargeUsd*KZT_PER_USD*passengers);
    const taxes=96*KZT_PER_USD;
    return {flights,seatSelection,fare,taxes,total:flights+seatSelection+fare+taxes};
  }
  function currentTotal(){
    return currentPriceBreakdown().total;
  }
  function refreshTotal(){
    const breakdown=currentPriceBreakdown();
    const summaryPrice=document.querySelector('.price-45');
    const flightPrice=document.querySelector('.amount-73');
    const fareLabel=document.querySelector('.label-75');
    const farePrice=document.querySelector('.amount-76');
    const taxesPrice=document.querySelector('.amount-79');
    const totalPrice=document.querySelector('.amount-83');
    const payButton=document.querySelector('.label-85');
    if(summaryPrice)summaryPrice.dataset.priceKzt=String(breakdown.total);
    if(flightPrice)flightPrice.dataset.priceKzt=String(breakdown.flights);
    if(fareLabel)fareLabel.textContent=state.fare==='Lite'?`${state.cabin} Lite fare`:`${state.cabin} ${state.fare} fare`;
    if(farePrice){
      if(breakdown.fare===0){farePrice.dataset.priceIncluded='true';farePrice.dataset.priceKzt='0';}
      else{delete farePrice.dataset.priceIncluded;farePrice.dataset.priceKzt=String(breakdown.fare);}
    }
    if(taxesPrice)taxesPrice.dataset.priceKzt=String(breakdown.taxes);
    if(totalPrice){
      let seatLine=document.querySelector('.experience-seat-line');
      if(!seatLine){seatLine=document.createElement('div');seatLine.className='experience-seat-line';seatLine.style.cssText='display:flex;justify-content:space-between;gap:12px;width:100%;font:14px Geist,sans-serif';const label=document.createElement('span');label.textContent='Seat selection';const value=document.createElement('strong');seatLine.append(label,value);document.querySelector('.divider-80')?.before(seatLine);}
      seatLine.lastElementChild.dataset.priceKzt=String(breakdown.seatSelection);
    }
    [totalPrice,payButton].forEach(element=>{if(element)element.dataset.priceKzt=String(breakdown.total)});
    updateCurrencyPrices();
  }
  // Значение поля по подписи: на страницах бронирования поля свёрстаны
  // парами «label-*» / «value-*», а не настоящими input.
  function fieldValueByLabel(root, label) {
    const blocks = [...root.querySelectorAll('[class^="field-"]')];
    const block = blocks.find(node => {
      const caption = node.querySelector('[class^="label-"]');
      return node.dataset.fieldLabel === label || caption && clean(caption.textContent).toLowerCase() === label;
    });
    const value = block && block.querySelector('[class^="value-"]');
    return value ? clean(value.querySelector('input')?.value ?? value.textContent) : '';
  }

  // Имена пассажиров со страницы «Who's travelling?» — они нужны в чеке.
  function collectPassengers() {
    const names = [];
    document.querySelectorAll('[class^="card-"]').forEach(card => {
      const title = card.querySelector('[class^="title-"]');
      if (!title || !card.querySelector('[data-field-label="first name"]')) return;
      const name = [fieldValueByLabel(card, 'first name'), fieldValueByLabel(card, 'last name')]
        .filter(Boolean).join(' ');
      if (name) names.push(name);
    });
    return names;
  }

  function passengersPage(){
    const forms=document.querySelector('.passenger-forms-47');
    if(forms){
      const template=forms.firstElementChild.cloneNode(true);
      const count=Math.max(1,(Number(state.adults)||1)+(Number(state.children)||0));
      while(forms.children.length>count)forms.lastElementChild.remove();
      while(forms.children.length<count)forms.append(template.cloneNode(true));
      [...forms.children].forEach((card,i)=>{card.querySelector('[class^="title-"]').textContent=`Passenger ${i+1}`;});
    }
    makeEditableValues();
    const names=collectPassengers();
    if(names.length){state.passengers=names;save();}
    const priceSummary=document.querySelector('.price-45');
    if(priceSummary)priceSummary.dataset.priceKzt=String(currentTotal());
    updateCurrencyPrices();
    // Имена перечитываем в момент перехода: поля на странице редактируемые,
    // и правки должны попасть в чек.
    bindText('Continue to payment',()=>{
      const required=[...document.querySelectorAll('[data-field-label="first name"] input,[data-field-label="last name"] input')];
      let firstInvalid=null;
      required.forEach(input=>{
        const invalid=!input.value.trim();input.setAttribute('aria-invalid',String(invalid));
        input.parentElement.parentElement.querySelector('.experience-field-error')?.remove();
        if(invalid){const error=document.createElement('div');error.className='experience-field-error';error.textContent='Please enter the passenger name';input.parentElement.after(error);firstInvalid ||= input;}
      });
      if(firstInvalid){firstInvalid.focus();return;}
      const edited=collectPassengers();
      if(edited.length)state.passengers=edited;
      save();go(routes.seats);
    });
    const nextLabel=document.querySelector('.label-105');if(nextLabel)nextLabel.textContent='Continue to seats';
  }

  function paymentPage(){
    makeEditableValues();
    refreshTotal();
    // Данные карты тоже живут в «value-*»: из номера берём последние 4 цифры,
    // чтобы они попали в чек, а имя держателя — как запасное имя пассажира.
    const cardDigits=fieldValueByLabel(document,'card number').replace(/\D/g,'');
    if(cardDigits)state.cardLast4=cardDigits.slice(-4);
    if(!(state.passengers||[]).length){
      const holder=fieldValueByLabel(document,'cardholder name');
      if(holder)state.passengers=[holder];
      save();
    }
    const payButton=document.querySelector('.button-84');
    if(payButton)clickable(payButton,completeBooking);
    findAll('Pay by card').forEach(el=>clickable(el,()=>toast('Card payment mode selected')));
    const paymentNote=document.querySelector('.security-51');if(paymentNote)paymentNote.textContent='Demo checkout · no charge';
  }
  // --- Чек и оформление брони ---------------------------------------------
  let bookingInFlight = false;

  function receiptRow(label, value) {
    const row = document.createElement('div');
    row.className = 'enair-receipt-row';
    const key = document.createElement('span');
    key.className = 'enair-receipt-key';
    key.textContent = label;
    const val = document.createElement('span');
    val.className = 'enair-receipt-value';
    val.textContent = value || '—';
    row.append(key, val);
    return row;
  }

  function receiptLine(label, amount, strong) {
    const line = document.createElement('div');
    line.className = 'enair-receipt-line' + (strong ? ' enair-receipt-line-total' : '');
    const key = document.createElement('span');
    key.textContent = label;
    const val = document.createElement('span');
    val.textContent = formatPriceKzt(amount);
    line.append(key, val);
    return line;
  }

  // Экран чека: остаётся на странице, «Download PDF» сохраняет настоящий
  // PDF-файл (ticket-pdf.js), а «Print» открывает системную печать.
  function showReceipt(booking, breakdown) {
    const existing = document.querySelector('.enair-receipt');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'enair-receipt';

    const card = document.createElement('div');
    card.className = 'enair-receipt-card';

    const head = document.createElement('div');
    head.className = 'enair-receipt-head';
    const brand = document.createElement('div');
    brand.className = 'enair-receipt-brand';
    brand.textContent = 'eNAir';
    const status = document.createElement('div');
    status.className = 'enair-receipt-status';
    status.textContent = 'PAID · DEMO';
    head.append(brand, status);

    const title = document.createElement('h2');
    title.className = 'enair-receipt-title';
    title.textContent = 'Booking receipt';

    const reference = document.createElement('p');
    reference.className = 'enair-receipt-ref';
    const refLabel = document.createElement('span');
    refLabel.textContent = 'Booking reference ';
    const refValue = document.createElement('strong');
    refValue.textContent = booking.reference || '—';
    reference.append(refLabel, refValue);

    const rows = document.createElement('div');
    rows.className = 'enair-receipt-rows';
    const passengers = (booking.passenger_names || []).filter(Boolean);
    rows.append(
      receiptRow('Passenger', passengers.length ? passengers.join(', ') : (booking.email || '')),
      receiptRow('Route', booking.departure_city && booking.arrival_city
        ? `${booking.departure_city} → ${booking.arrival_city}` : ''),
      receiptRow('Flight', booking.flight_number),
      receiptRow('Departure', booking.departure_time),
      receiptRow('Arrival', booking.arrival_time),
      receiptRow('Cabin / fare', [booking.cabin, booking.fare].filter(Boolean).join(' · ')),
      receiptRow('Travellers', booking.passengers ? `${booking.passengers}` : ''),
      receiptRow('Paid with', booking.card_last4 ? `Card •••• ${booking.card_last4}` : 'Card (demo checkout)'),
      receiptRow('Issued', booking.created_at)
    );

    const money = document.createElement('div');
    money.className = 'enair-receipt-money';
    const seatsLeft = Number(booking.seats_left);
    if (Number.isFinite(seatsLeft)) {
      const seats = document.createElement('p');
      seats.className = 'enair-receipt-seats';
      seats.textContent = seatsLeft > 0
        ? `${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} left on this flight after your booking`
        : 'This booking took the last seats on the flight';
      money.append(seats);
    }
    const breakdownLines = document.createElement('div');
    breakdownLines.className = 'enair-receipt-breakdown';
    breakdownLines.append(
      receiptLine('Flights', breakdown.flights),
      ...(breakdown.seatSelection ? [receiptLine('Seat selection', breakdown.seatSelection)] : []),
      receiptLine(`${booking.cabin || 'Economy'} ${booking.fare || ''} fare`.trim(), breakdown.fare),
      receiptLine('Taxes & fees', breakdown.taxes)
    );
    const total = document.createElement('p');
    total.className = 'enair-receipt-total';
    total.textContent = formatPriceKzt(breakdown.total);
    const totalCaption = document.createElement('p');
    totalCaption.className = 'enair-receipt-caption';
    totalCaption.textContent = 'Total charged in tenge (₸)';
    money.append(breakdownLines, total, totalCaption);

    const note = document.createElement('p');
    note.className = 'enair-receipt-note';
    note.textContent = 'This is a prototype checkout: no real payment was processed, and the receipt is a demo document. Keep the booking reference to look the booking up.';

    const actions = document.createElement('div');
    actions.className = 'enair-receipt-actions';
    const downloadButton = document.createElement('button');
    downloadButton.type = 'button';
    downloadButton.className = 'enair-receipt-print';
    downloadButton.textContent = 'Download PDF';
    downloadButton.addEventListener('click', () => {
      if (window.enairTicketPDF) window.enairTicketPDF.download('e-ticket');
      else window.print();
    });
    const printButton = document.createElement('button');
    printButton.type = 'button';
    printButton.className = 'enair-receipt-close';
    printButton.textContent = 'Print';
    printButton.addEventListener('click', () => window.print());
    const homeButton = document.createElement('button');
    homeButton.type = 'button';
    homeButton.className = 'enair-receipt-close';
    homeButton.textContent = 'Back to eNAir home';
    homeButton.addEventListener('click', () => go(routes.home));
    actions.append(downloadButton, printButton, homeButton);

    card.append(head, title, reference, rows, money, note, actions);
    overlay.append(card);
    document.body.append(overlay);
    downloadButton.focus();
  }

  async function completeBooking(){
    if(bookingInFlight)return;
    if(!activeUser){requireAuthentication(completeBooking);return;}
    const flight=state.flight;
    if(!flight){toast('Choose a flight first.');go(routes.search);return;}
    if(!flight.id){
      toast('This demo flight is not linked to the schedule — choose a flight on the Book Flights page.');
      return;
    }
    const passengers=Math.max(1,(Number(state.adults)||1)+(Number(state.children)||0));
    if(Number(flight.seats)===0){toast('This flight is sold out.');return;}
    if(Number.isFinite(Number(flight.seats))&&Number(flight.seats)<passengers){
      toast(`Only ${flight.seats} seats are left on this flight.`);
      return;
    }

    const breakdown=currentPriceBreakdown();
    const names=(state.passengers||[]).slice(0,passengers);
    const payButton=document.querySelector('.button-84');
    const payLabel=document.querySelector('.label-85');
    const originalLabel=payLabel?payLabel.textContent:'';

    bookingInFlight=true;
    if(payButton)payButton.classList.add('enair-issuing');
    if(payLabel)payLabel.textContent='Issuing ticket…';

    try{
      const result=await apiRequest('/api/book',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          user_id:activeUser.id,
          flight_id:flight.id,
          passengers,
          cabin:state.cabin,
          fare:state.fare,
          total:breakdown.total,
          passenger_names:names,
          seats:state.seats||[],
          card_last4:state.cardLast4||''
        })
      });
      const booking=(result&&result.booking)||{};
      state.confirmation=booking.reference||'';
      state.receipt={booking,breakdown};
      if(Number.isFinite(Number(booking.seats_left)))state.flight=Object.assign({},flight,{seats:Number(booking.seats_left)});
      save();
      go(routes.confirmation);
    }catch(error){
      console.error('Booking failed:',error.message);
      if(error.status===409)toast(serverMessage(error.message));
      else if(error.status===401){toast('Your session has expired — please sign in again.');requireAuthentication(()=>{});}
      else toast(serverMessage(error.message)||'The booking could not be completed.');
    }finally{
      bookingInFlight=false;
      if(payButton)payButton.classList.remove('enair-issuing');
      if(payLabel)payLabel.textContent=originalLabel;
    }
  }

  function fleetPage(){
    const aircraftLinks=[
      ['.frame-39 .explore-47',routes.fleetA350],
      ['.frame-63 .explore-64',routes.fleet787],
      ['.frame-80 .explore-81',routes.fleetA380]
    ];
    aircraftLinks.forEach(([selector,url])=>{
      const link=document.querySelector(selector);
      if(link)clickable(clickableTarget(link),()=>go(url));
    });
    bindText('Book Now',()=>go(routes.booking));
  }
  function loyaltyPage(){
    bindText('Join eNAir Rewards',()=>go(routes.enrollment));
    // Tier cards show a useful detail panel when clicked.
    ['Silver','Gold','Platinum'].forEach(t=>findAll(t).forEach(el=>clickable(el,()=>toast(`${t} tier selected`))));
    const controls=[
      ['.new-york-jfk-154','airport','JFK','Departure airport'],
      ['.london-lhr-158','airport','LHR','Destination airport'],
      ['.business-sanctuary-163','cabin','Business','Fare class'],
      ['.gold-member-167','tier','Gold','Membership tier']
    ];
    const airportsByCode={
      JFK:{label:'New York (JFK)',lat:40.6413,lon:-73.7781},
      LHR:{label:'London (LHR)',lat:51.47,lon:-0.4543},
      CDG:{label:'Paris (CDG)',lat:49.0097,lon:2.5479},
      FCO:{label:'Rome (FCO)',lat:41.8003,lon:12.2389},
      NRT:{label:'Tokyo (NRT)',lat:35.772,lon:140.3929},
      KIX:{label:'Kyoto (KIX)',lat:34.4347,lon:135.244},
      KEF:{label:'Reykjavik (KEF)',lat:63.985,lon:-22.6056},
      HAN:{label:'Hanoi (HAN)',lat:21.2187,lon:105.8042},
      ATH:{label:'Athens (ATH)',lat:37.9364,lon:23.9445},
      SIN:{label:'Singapore (SIN)',lat:1.3644,lon:103.9915},
      SYD:{label:'Sydney (SYD)',lat:-33.9399,lon:151.1753},
      BCN:{label:'Barcelona (BCN)',lat:41.2974,lon:2.0833},
      GIG:{label:'Rio de Janeiro (GIG)',lat:-22.9105,lon:-43.1631},
      AKL:{label:'Auckland (AKL)',lat:-37.0082,lon:174.785},
      DXB:{label:'Dubai (DXB)',lat:25.2532,lon:55.3657},
      DOH:{label:'Doha (DOH)',lat:25.2731,lon:51.6081},
      GRU:{label:'Sao Paulo (GRU)',lat:-23.4356,lon:-46.4731},
      DPS:{label:'Bali (DPS)',lat:-8.7482,lon:115.1672}
    };
    const options={
      airport:Object.entries(airportsByCode).map(([code,airport])=>[code,airport.label]),
      cabin:[['Economy','Economy'],['Premium','Premium'],['Business','Business Sanctuary'],['First','First']],
      tier:[['Silver','Silver Member'],['Gold','Gold Member'],['Platinum','Platinum Member'],['Diamond','Diamond Member']]
    };
    const fields={};
    controls.forEach(([selector,type,initial,label])=>{
      const current=document.querySelector(selector);
      if(!current)return;
      const select=document.createElement('select');
      select.className=`enair-miles-select${type==='airport'?' enair-miles-airport-select':''}`;
      select.setAttribute('aria-label',label);
      options[type].forEach(([value,text])=>{
        const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
      });
      select.value=initial;
      current.replaceWith(select);
      fields[type+(type==='airport'?(selector.includes('new-york')?'From':'To'):'')]=select;
    });
    const calculator=document.querySelector('.frame-168');
    const recalculate=()=>{
      const origin=airportsByCode[fields.airportFrom.value];
      const destination=airportsByCode[fields.airportTo.value];
      const radians=value=>value*Math.PI/180;
      const dLat=radians(destination.lat-origin.lat);
      const dLon=radians(destination.lon-origin.lon);
      const distance=2*3958.8*Math.asin(Math.sqrt(Math.sin(dLat/2)**2+Math.cos(radians(origin.lat))*Math.cos(radians(destination.lat))*Math.sin(dLon/2)**2));
      const baseMiles=origin===airportsByCode.JFK&&destination===airportsByCode.LHR?3440:Math.round(distance/10)*10;
      const tierBonus={Silver:.10,Gold:.25,Platinum:.50,Diamond:.75}[fields.tier.value];
      const cabinBonus={Economy:0,Premium:.10,Business:.325,First:.50}[fields.cabin.value];
      const tierMiles=Math.round(baseMiles*tierBonus);
      const cabinMiles=Math.round(baseMiles*cabinBonus/10)*10;
      const total=baseMiles+tierMiles+cabinMiles;
      const totalValue=document.querySelector('[class~="5-420-173"]');
      if(totalValue)totalValue.textContent=total.toLocaleString('en-US');
      const breakdown=[
        [document.querySelector('.base-flight-miles-3-440-177'),`• Base Flight Miles: ${baseMiles.toLocaleString('en-US')}`],
        [document.querySelector('[class~="25-gold-multiplier-boost-860-178"]'),`• ${fields.tier.options[fields.tier.selectedIndex].textContent} bonus: +${tierMiles.toLocaleString('en-US')}`],
        [document.querySelector('.business-class-bonus-1-120-179'),`• ${fields.cabin.options[fields.cabin.selectedIndex].textContent} bonus: +${cabinMiles.toLocaleString('en-US')}`]
      ];
      breakdown.forEach(([element,text])=>{if(element)element.textContent=text;});
    };
    Object.values(fields).forEach(select=>select.addEventListener('change',recalculate));
    if(calculator)clickable(calculator,()=>{recalculate();toast('Your eNMiles estimate has been updated')});
    recalculate();
  }
  function aircraftPage(){
    const pageRoot=document.querySelector('[data-aircraft]');
    if(!pageRoot)return;
    const model=pageRoot.dataset.aircraft;
    const aircraftCodes={a350:'A350-H2',787:'787-E',a380:'A380-X'};
    document.title=`${aircraftCodes[model]||'eNAir aircraft'} | eNAir Fleet`;
    const booking=document.querySelector('.aircraft-book');
    if(booking)clickable(booking,()=>go(routes.booking));
    const back=document.querySelector('.aircraft-back');
    if(back)back.href=routes.fleet;
  }
  function aboutPage(){
    bindText('Get in Touch',()=>document.querySelector('.contact-section-86')?.scrollIntoView({behavior:'smooth'})||toast('Contact section'));
    bindText('Our Aerospace HQ',()=>toast('eNAir Aerospace HQ · Singapore')); 
    const form=document.querySelector('.contact-message-form');
    if(form){
      form.addEventListener('submit',event=>{
        event.preventDefault();
        const status=form.querySelector('[role="status"]');
        if(status)status.textContent='Your message has been sent. Our team will be in touch soon.';
        form.reset();
        toast('Message sent successfully');
      });
    }
  }
  function enrollmentPage(){
    const form=document.querySelector('.enrollment-form');
    if(!form)return;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const name=form.elements.namedItem('name').value.trim();
      localStorage.setItem('enairMember','true');
      form.hidden=true;
      const success=document.querySelector('.enrollment-success');
      if(success){
        const copy=success.querySelector('.enrollment-success-copy');
        if(copy)copy.textContent=`Welcome, ${name}. Your sample eNAir Rewards profile is ready.`;
        success.hidden=false;
      }
    });
  }
  function curatedTripPage(){
    const trip=document.querySelector('[data-curated-trip]');
    const destination=trip?.dataset.destination;
    document.querySelectorAll('.curated-trip-book').forEach(booking=>clickable(booking,()=>{if(destination)setDestination(destination);go(routes.search)}));
  }

  // Страница историй пассажиров: кнопки ведут в бронирование и в контакты.
  function experiencesPage(){
    document.querySelectorAll('[data-exp-cta]').forEach(button=>{
      clickable(button,()=>go(button.dataset.expCta==='booking'?routes.booking:routes.about));
    });
  }

  function confirmationPage(){
    const receipt=state.receipt;
    if(!receipt)return;
    const booking=receipt.booking||{};
    const ref=booking.reference||state.confirmation||'';
    const set=(selector,value)=>{const el=document.querySelector(selector);if(el&&value)el.textContent=value;};
    const flight=state.flight||{};
    document.querySelectorAll('.ticket-flight .time').forEach((el,i)=>{el.textContent=(i?flight.arr:flight.dep)||'—';});
    document.querySelectorAll('.ticket-flight .ap').forEach((el,i)=>{el.textContent=(i?flight.to:flight.from)||'—';});
    document.querySelectorAll('.ticket-flight .small').forEach((el,i)=>{el.textContent=i?(state.departureDate?displayDate(state.departureDate):''):(flight.duration||'');});
    set('.confirm > p.muted','Your booking is saved. You can print your e-ticket or manage your trip below.');
    set('.ticket-main > div:first-child .small',flight.aircraft);
    set('.ref span:last-child',ref);
    set('.ticket-stub div div:nth-child(2)',ref);
    set('.confirm > p strong',booking.email||(activeUser&&activeUser.email));
    const origin=state.fromName||booking.departure_city||'';
    const destination=state.toName||booking.arrival_city||'';
    const airports=[...document.querySelectorAll('.ticket-flight .ap')];
    if(airports[0])airports[0].textContent=`${state.from||''} · ${origin}`.trim();
    if(airports[1])airports[1].textContent=`${state.to||''} · ${destination}`.trim();
    const baggageByFare={Lite:'1 × 8 kg cabin bag',Flex:'1 × 23 kg checked bag',Business:'2 × 32 kg checked bags',First:'2 × 32 kg checked bags'};
    const boardingTime=dep=>{
      const match=String(dep||'').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if(!match)return '45 min before departure';
      let hours=Number(match[1])%12+(/pm/i.test(match[3])?12:0);
      let minutes=hours*60+Number(match[2])-45;
      if(minutes<0)minutes+=1440;
      const suffix=Math.floor(minutes/60)%24>=12?'PM':'AM';
      const hour12=Math.floor(minutes/60)%12||12;
      return `${String(hour12).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')} ${suffix}`;
    };
    const values=[booking.flight_number,booking.terminal_gate||'At check-in',booking.passengers?`${booking.passengers} passengers`:null,(state.seats||[]).join(' · ')||'Assigned at check-in',[booking.cabin,booking.fare].filter(Boolean).join(' '),booking.boarding_time||boardingTime(flight.dep),booking.baggage||baggageByFare[state.fare]||'Per fare rules',formatPriceKzt(receipt.breakdown?.total)];
    const cells=[...document.querySelectorAll('.ticket-grid > div strong')];
    values.forEach((value,index)=>{if(value&&cells[index])cells[index].textContent=value;});
    // The stub repeats the fare and seats; keep it in sync with the booking.
    const fareText=[booking.cabin,booking.fare].filter(Boolean).join(' ')||state.fare||'';
    const seatText=(state.seats||[]).join(' · ')||'Assigned at check-in';
    document.querySelectorAll('.ticket-stub > div').forEach(row=>{
      const label=row.querySelector('span.muted');const value=row.querySelector('strong');
      if(!label||!value)return;
      if(/fare/i.test(label.textContent)&&fareText)value.textContent=fareText;
      if(/seats/i.test(label.textContent))value.textContent=seatText;
    });
    const qr=document.querySelector('.barcode');
    if(qr&&ref){
      qr.setAttribute('aria-label',`QR code for booking ${ref}`);
      qr.style.cssText='width:132px;height:132px;margin:12px auto;background:#fff;border-radius:12px;display:grid;place-items:center';
      const script=document.createElement('script');script.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';script.onload=()=>new window.QRCode(qr,{text:ref,width:116,height:116,colorDark:'#0f172a',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});document.head.append(script);
    }
    const ticketLink=document.querySelector('.ticket-actions .btn-primary');
    if(ticketLink)ticketLink.textContent='Download e-ticket';
    const manage=document.querySelector('.confirm .link');
    if(manage)manage.href=routes.profile;
  }
  function authFormsPage(){
    document.addEventListener('submit',async event=>{
      const form=event.target;
      if(!(form instanceof HTMLFormElement)||!['signin','signup'].includes(form.id))return;
      event.preventDefault();event.stopImmediatePropagation();
      const signup=form.id==='signup';
      const email=form.querySelector('#email')?.value.trim()||'';
      const password=form.querySelector('#password')?.value||'';
      const first=form.querySelector('#first')?.value.trim()||'';
      const last=form.querySelector('#last')?.value.trim()||'';
      const emailOk=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
      const passOk=signup?password.length>=8&&/[a-z]/i.test(password)&&/\d/.test(password):password.length>=8;
      const valid=emailOk&&passOk&&(!signup||(first.length>=2&&last.length>=2&&password===form.querySelector('#confirm')?.value&&form.querySelector('#terms')?.checked));
      ['f-email','f-pass','f-first','f-last','f-confirm','f-terms'].forEach(id=>{const field=form.querySelector(`#${id}`);if(field)field.classList.toggle('has-error',!valid&&((id==='f-email'&&!emailOk)||(id==='f-pass'&&!passOk)||(id==='f-first'&&first.length<2)||(id==='f-last'&&last.length<2)||(id==='f-confirm'&&password!==form.querySelector('#confirm')?.value)||(id==='f-terms'&&!form.querySelector('#terms')?.checked)));});
      if(!valid)return;
      let message=form.querySelector('.enair-form-message');
      if(!message){message=document.createElement('p');message.className='enair-form-message';message.setAttribute('role','status');form.append(message);}
      const submit=form.querySelector('[type="submit"]');if(submit){submit.disabled=true;submit.dataset.label=submit.textContent;submit.textContent=signup?'Creating account…':'Signing in…';}
      try{
        const response=await fetch(`${API_BASE}/api/${signup?'register':'login'}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:`${first} ${last}`.trim(),email,password})});
        const result=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(serverMessage(result.error)||'Unable to complete this request.');
        if(!result.user)throw new Error('The server did not return an account.');
        localStorage.setItem(authStorageKey,JSON.stringify({id:result.user.id,email:result.user.email,membership:result.user.membership_number||''}));
        go('enair-account.html');
      }catch(error){message.textContent=error.message||'Could not connect to the account service.';}
      finally{if(submit){submit.disabled=false;submit.textContent=submit.dataset.label||'Continue';}}
    },true);
  }

  function profilePage(){
    document.querySelectorAll('a[href="#"]').forEach(link=>{
      const label=clean(link.textContent);
      if(/My bookings|Bookings/i.test(label))link.href=routes.confirmation;
      else if(/Payment methods|Miles|Settings/i.test(label))link.href=routes.loyalty;
    });
    document.querySelectorAll('.nav-actions a.btn-dark,.profile-actions a').forEach(link=>{
      if(/Sign out/i.test(link.textContent))link.addEventListener('click',()=>localStorage.removeItem(authStorageKey));
    });
    const receipt=state.receipt;
    if(receipt?.booking){
      const ref=receipt.booking.reference||state.confirmation;
      const bookingLink=document.querySelector('.profile-booking a,.booking-card a');
      if(bookingLink&&ref)bookingLink.href=routes.confirmation;
    }
  }

  function helpPage(){
    const search=document.querySelector('.search-lg input');
    const articles=[...document.querySelectorAll('.cat,.article')];
    search?.addEventListener('input',()=>{
      const query=clean(search.value).toLowerCase();
      articles.forEach(article=>article.hidden=!!query&&!clean(article.textContent).toLowerCase().includes(query));
    });
    findAll('Contact support').forEach(el=>{if(el.tagName==='A')el.href=routes.about;});
    const assistant=document.querySelector('.help-cta button');
    if(assistant)clickable(assistant,()=>document.querySelector('.enair-assistant-toggle,.assistant-toggle')?.click());
  }

  function informationalFallbacks(){
    const info={
      'Privacy Policy':'This prototype does not collect or transmit personal information. Booking details are stored only in this browser so the sample booking flow can keep your selections between pages.',
      'Terms of Use':'eNAir is a demonstration website. Fares, schedules, route availability, and service descriptions are illustrative and are not a real offer to transport passengers.',
      'Sustainability':'eNAir is designed around hydrogen-hybrid aircraft, lower-emission operations, and AI-assisted routing. The sustainability figures shown on this prototype are concept illustrations.',
      'Careers':'Explore future roles in aerospace engineering, sustainable aviation, customer experience, and digital product development. This prototype is not connected to a live recruitment system.',
      'Pressroom':'The eNAir pressroom would provide company announcements, media resources, leadership contacts, and the latest fleet and route news. For this prototype, contact the team through About & Contact.',
      'Press Room':'The eNAir pressroom would provide company announcements, media resources, leadership contacts, and the latest fleet and route news. For this prototype, contact the team through About & Contact.',
      'Corporate Travel':'Plan business travel with flexible fares, consolidated passenger details, and itinerary support. Start a sample booking with Book Flights.',
      'Global Lounge Network':'eNAir lounge access is planned around quiet work areas, private rest spaces, and curated dining at major network hubs. Availability depends on fare and destination.',
      'Partner Flights':'Partner-flight information would include eligible airline connections, transfer guidance, and through-ticket options. This prototype currently demonstrates eNAir-operated routes only.',
      'Help Center':'Find help with booking changes, travel documents, check-in, and account access. For personal assistance in this prototype, use the Contact Support link.',
      'Flight Status':'Flight status is not connected to live airline data in this prototype. Choose a flight in the booking flow to see the sample itinerary details.',
      'Baggage Claim':'For a delayed or missing bag, keep your baggage tag and travel itinerary available and contact the arrival airport baggage desk. This prototype does not submit real claims.',
      'Refund Policies':'Refund eligibility depends on fare conditions, cancellation timing, and applicable passenger-protection rules. Review the selected fare before booking; this prototype does not process real refunds.',
      'Accessible Travel':'Request mobility assistance, accessible seating, or support for sensory and communication needs before travel. Contact the airline support team in advance so arrangements can be confirmed.',
      'Corporate Offices':'eNAir corporate operations are represented as a global aerospace company in this concept. Contact Support can route general questions to the appropriate team.',
      'Affiliate Inquiries':'Affiliate partners can request information about referral tracking, approved brand materials, and commission terms. No affiliate accounts are active in this prototype.',
      'Strategic Alliances':'Airline, airport, and technology partners can discuss network connectivity, sustainable aviation, and customer-service integrations with the eNAir partnerships team.',
      'Developer API':'The eNAir developer API is a concept for searching routes, checking schedules, and managing sample bookings. No production API endpoint or credentials are available in this prototype.',
      'Regulatory Filings':'This prototype is not a public company filing system and does not publish audited financial or regulatory documents.',
      'Contact Support':'For booking, accessibility, or baggage questions, use the contact form on the About & Contact page. This prototype does not send submitted messages to a live support team.'
    };
    Object.entries(info).forEach(([title,message])=>findAll(title).forEach(el=>clickable(el,()=>{
      const body=document.createElement('div');
      const paragraph=document.createElement('p');paragraph.textContent=message;paragraph.style.cssText='line-height:1.7;margin:0';
      body.append(paragraph);
      modal(title,'eNAir information',body);
    })));
  }
  function globalFallbacks(){
    bindText('Search',()=>go(routes.search));
    bindText('View Flights',()=>go(routes.search));
    bindText('Book Now',()=>go(routes.booking)); bindText('Book Flights',()=>go(routes.booking));
    bindText('Contact Support',()=>go(routes.about));
  }

  function mobileMenu(){
    const navigation=document.querySelector('.sticky-navigation-2,.navigation-2,.nav');
    // На мобильных страницах уже есть своя иконка меню — вторую кнопку не добавляем.
    if(navigation&&!navigation.querySelector('.menu-mobile')&&!navigation.querySelector('[class^="menu-"]')){
      const button=document.createElement('button');
      button.type='button';
      button.className='menu-mobile';
      button.textContent='Menu';
      navigation.append(button);
    }
    document.querySelectorAll('[class^="menu-"]').forEach(menu=>{
      menu.setAttribute('aria-label','Open navigation menu');
      clickable(menu,()=>{
        const choices=document.createElement('div');choices.className='enair-grid';
        [['Destinations',routes.destinations],['Book Flights',routes.booking],['Our Fleet',routes.fleet],['Loyalty',routes.loyalty],['Manage Booking','enair-manage-booking.html'],['Help',routes.help],['About eNAir',routes.about],['Sign in',routes.signin]]
          .forEach(([label,url])=>{const button=document.createElement('button');button.className='enair-choice';button.textContent=label;button.onclick=()=>go(url);choices.append(button)});
        modal('Explore eNAir','Choose a page',choices);
      });
    });
  }

  injectResponsive(); injectCSS(); globalNav();
  authFormsPage();
  if(is('enair-homepage.html')||is('mobile-homepage.html')) homePage();
  if(is('enair-booking.html')||is('mobile-booking.html')) bookingPage();
  if(is('enair-destinations.html')) destinationsPage();
  if(is('booking-search.html')) searchPage();
  if(is('mobile-search.html')) mobileSearchPage();
  if(is('booking-select-fare.html')) farePage();
  if(is('booking-passengers.html')) passengersPage();
  if(is('booking-confirmation.html')) confirmationPage();
  if(is('enair-profile.html')) profilePage();
  if(is('enair-help.html')) helpPage();
  if(is('booking-payment.html')) paymentPage();
  if(is('enair-fleet-experience.html')) fleetPage();
  if(is('enair-loyalty.html')) loyaltyPage();
  if(is('enair-rewards-enrollment.html')) enrollmentPage();
  if(is('fleet-a350.html')||is('fleet-787.html')||is('fleet-a380.html')) aircraftPage();
  if(is('enair-about-contact.html')) aboutPage();
  if(is('curated-iceland.html')||is('curated-vietnam-bali.html')||is('curated-greece.html')) curatedTripPage();
  if(is('enair-experiences.html')) experiencesPage();
  // Меню нужно на всех страницах: на узких экранах обычные ссылки скрыты.
  mobileMenu();
  globalFallbacks(); informationalFallbacks();
  updateDisplayedRoute();
  if(is('booking-passengers.html')||is('booking-payment.html')){
    const flight=state.flight;
    if(flight){
      const route=document.querySelector('.flight-41');const details=document.querySelector('.details-42');const tier=document.querySelector('.tier-44');
      if(route)route.textContent=`${flight.from} ${flight.dep} → ${flight.to} ${flight.arr}`;
      if(details)details.textContent=`${flight.no} · ${flight.aircraft} · ${displayDate(state.departureDate)} · ${flight.duration}`;
      if(tier){const pax=Math.max(1,(Number(state.adults)||1)+(Number(state.children)||0));tier.textContent=`${state.cabin} ${state.fare} · ${pax} passenger${pax===1?'':'s'}`;}
    }
  }
  injectReveal();
  if(!document.querySelector('link[href="experience.css"]')){const experienceStyle=document.createElement('link');experienceStyle.rel='stylesheet';experienceStyle.href='experience.css';document.head.append(experienceStyle);}
  const experienceScript=document.createElement('script');experienceScript.src='experience.js';document.body.append(experienceScript);

  // Виджет ассистента подключается отдельным файлом, чтобы не раздувать navigation.js.
  function loadAssistant() {
    if (document.getElementById('enair-assistant-script')) return;
    const script = document.createElement('script');
    script.id = 'enair-assistant-script';
    script.src = 'assistant.js';
    script.defer = true;
    document.body.appendChild(script);
  }
  if (document.body) loadAssistant();
  else document.addEventListener('DOMContentLoaded', loadAssistant);
})();
