// Preloaded only in test-delivery's Next subprocess. No fetch is forwarded.
const assert = require("node:assert/strict");
const { once } = require("node:events");

const data = new Map();
function redis([command, key, value, ...args]) {
  switch (command.toLowerCase()) {
    case "get":
      return { result: data.has(key) ? Buffer.from(data.get(key)).toString("base64") : null };
    case "set":
      if (args.some(arg => String(arg).toLowerCase() === "nx") && data.has(key)) return { result: null };
      data.set(key, value);
      return { result: "OK" };
    case "eval": {
      // Model claimEmailDelivery's atomic transition, not a general Lua interpreter.
      const [deliveryKey, next] = args;
      assert.match(deliveryKey, /^scorekit:email:/);
      assert.equal(JSON.parse(next).status, "sending");
      if (data.has(deliveryKey) && JSON.parse(data.get(deliveryKey)).status !== "failed") {
        return { result: 0 };
      }
      data.set(deliveryKey, next);
      return { result: 1 };
    }
    default:
      throw new Error("Unexpected Redis operation");
  }
}

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (new URL(request.url).origin === "https://store.invalid") {
    const commands = await request.json();
    return Response.json(Array.isArray(commands[0]) ? commands.map(redis) : redis(commands));
  }
  if (request.url === "https://api.brevo.com/v3/smtp/email") {
    const message = await request.json();
    assert.equal(message.to[0].email, "qa@example.invalid");
    assert.match(message.attachment[0].content.slice(0, 5), /^JVBER/);
    // Keep the provider pending until the browser has verified the report.
    process.send("provider");
    const [status] = await once(process, "message", { signal: request.signal });
    return Response.json({}, { status });
  }
  process.send("unexpected request");
  throw new Error("External request blocked");
};
