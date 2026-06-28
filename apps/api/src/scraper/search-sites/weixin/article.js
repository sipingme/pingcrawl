/* @meta
{
  "name": "weixin/article",
  "description": "获取微信公众号文章内容",
  "domain": "mp.weixin.qq.com",
  "args": {},
  "readOnly": true,
  "example": "bws weixin/article"
}
*/

async function(args) {
  // 检查是否在微信公众号文章页面
  if (!location.href.includes('mp.weixin.qq.com')) {
    return {
      error: 'Not on WeChat article page',
      hint: 'First open the article: openclaw browser open <article_url>'
    };
  }

  // 检查是否需要验证
  const captchaEl = document.querySelector('.weui-msg__title');
  if (captchaEl && captchaEl.textContent.includes('验证')) {
    return {
      error: 'Captcha required',
      hint: 'Please complete the verification in the browser first'
    };
  }

  // 提取文章信息
  const titleEl = document.querySelector('#activity-name, .rich_media_title');
  const authorEl = document.querySelector('#js_name, .rich_media_meta_nickname');
  const contentEl = document.querySelector('#js_content, .rich_media_content');
  const publishTimeEl = document.querySelector('#publish_time, .rich_media_meta_text');
  
  if (!titleEl || !contentEl) {
    return {
      error: 'Failed to extract article content',
      hint: 'Page structure may have changed or article not fully loaded'
    };
  }

  // 提取正文文本
  const paragraphs = [];
  const sections = contentEl.querySelectorAll('p, section');
  sections.forEach(el => {
    const text = el.textContent?.trim();
    if (text && text.length > 0) {
      paragraphs.push(text);
    }
  });

  // 提取图片
  const images = [];
  const imgEls = contentEl.querySelectorAll('img[data-src], img[src]');
  imgEls.forEach(img => {
    const src = img.getAttribute('data-src') || img.src;
    if (src && !src.includes('data:image')) {
      images.push(src);
    }
  });

  return {
    title: titleEl.textContent?.trim() || '',
    author: authorEl?.textContent?.trim() || '',
    publishTime: publishTimeEl?.textContent?.trim() || '',
    url: location.href,
    content: paragraphs.join('\n\n'),
    paragraphCount: paragraphs.length,
    imageCount: images.length,
    images: images.slice(0, 10)
  };
}
