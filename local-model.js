(() => {
  "use strict";
  const model = 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf';
  const base = './assets/wllama-4.1.0/';
  let engine;
  const system = 'Ты Интеон. Говори по-русски на «ты», отвечай коротко, живо, с иронией, без хамства. Не придумывай факты. Если не уверен в ответе или сообщение бессмысленное, напиши только [тишина]. Не пиши рассуждения, ссылки или команды для терминала.';

  async function load(signal, progressCallback) {
    const {Wllama, LoggerWithoutDebug} = await import(base + 'index.js');
    const worker = new Wllama({default: base + 'wllama.wasm'}, {
      suppressNativeLog: true, allowOffline: true, logger: LoggerWithoutDebug
    });
    try {
      await worker.loadModelFromUrl(model, {
        n_ctx: 2048, n_threads: 1, n_batch: 128, n_gpu_layers: 0,
        progressCallback, signal, retries: 2
      });
      signal.throwIfAborted();
      engine = worker;
    } catch (error) {
      await worker.exit().catch(() => {});
      throw error;
    }
  }

  async function answer(text, context, abortSignal) {
    if (!engine) return '';
    const messages = [{role:'system', content:system}, ...context, {role:'user', content:text.slice(0, 1000)}];
    const reply = await engine.createChatCompletion({
      messages, max_tokens: 210, temperature: 0.55, top_p: 0.88, top_k: 20,
      repeat_penalty: 1.1, chat_template_kwargs: {enable_thinking: false}, abortSignal
    });
    const output = reply.choices[0].message.content?.trim() || '';
    if (!output || /тишина|<think>|\[silence\]|https?:\/\//i.test(output) || reply.choices[0].finish_reason === 'length') return '';
    return output;
  }

  async function remove() {
    const {CacheManager} = await import(base + 'index.js');
    const current = engine;
    engine = null;
    if (current) await current.exit();
    await new CacheManager().delete(model);
  }

  window.InteonLocal = {load, answer, remove, get ready(){return Boolean(engine)}};
})();
