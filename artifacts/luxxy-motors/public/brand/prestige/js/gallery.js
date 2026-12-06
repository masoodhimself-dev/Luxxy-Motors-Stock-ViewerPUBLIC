// The archive's Slick and Magnific Popup plugins, with its vehicle-gallery options.
// The page capture already contains Slick's generated wrappers. Supply the original
// slide children to the plugin so it can calculate sizes for the live photographs.
(function ($) {
  const main = $('.slick--vehicle-gallery-main');
  const thumbs = $('.slick--vehicle-gallery-thumbs');
  [main, thumbs].forEach(slider => {
    const slides = slider.find('.slick-track > .slick-slide').detach();
    slides.removeClass('slick-slide slick-active slick-current').removeAttr('style aria-hidden tabindex');
    slider.empty().removeClass('slick-initialized slick-slider slick-vertical').append(slides);
  });
  main.slick({ slidesToShow: 1, slidesToScroll: 1, lazyLoad: 'ondemand', arrows: true,
    prevArrow: "<span class='slick-prev main'>&lt;</span>", nextArrow: "<span class='slick-next main'>&gt;</span>",
    asNavFor: '.slick--vehicle-gallery-thumbs', fade: true, autoplay: true, swipeToSlide: true });
  thumbs.slick({ slidesToShow: 3, slidesToScroll: 1, lazyLoad: 'ondemand', arrows: false,
    asNavFor: '.slick--vehicle-gallery-main', focusOnSelect: true, autoplay: true, swipeToSlide: true,
    vertical: true, verticalSwiping: true, responsive: [{ breakpoint: 480,
      settings: { slidesToShow: 3, slidesToScroll: 1, vertical: false, verticalSwiping: false } }] });
  main.magnificPopup({ delegate: 'a', type: 'image', gallery: { enabled: true } });
  $('#open-gallery').on('click', () => main.magnificPopup('open', main.slick('slickCurrentSlide')));
  main.find('img').one('load', () => { main.slick('setPosition'); thumbs.slick('setPosition'); });
})(window.jQuery);
