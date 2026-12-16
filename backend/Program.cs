using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Xml;
using System.Xml.Linq;

internal static class Program
{
    private const string Origin = "http://127.0.0.1:18741";
    private const string Prefix = "/api/v1/";
    private const int BodyLimit = 4096;

    public static int Main(string[] args)
    {
        if (args.Length != 1 || args[0] != "--test-kiosk") return 2;
        var clock = Stopwatch.StartNew();
        Func<long> seconds = () => clock.ElapsedMilliseconds / 1000;
        var presence = new TestPresence(seconds);
        var api = new ResetApi(new TestDirectory(), presence, seconds);
        using (var host = new HttpListener())
        {
            host.Prefixes.Add(Origin + "/");
            try
            {
                host.Start();
                Console.OutputEncoding = new UTF8Encoding(false);
                var input = new Thread(() => ReadConfirmation(presence)) { IsBackground = true };
                input.Start();
                Console.WriteLine("READY");
                while (host.IsListening) Serve(host.GetContext(), api);
                return 0;
            }
            catch (HttpListenerException) { Console.Error.WriteLine("測試站無法監聽。"); return 3; }
        }
    }

    private static void ReadConfirmation(TestPresence presence)
    {
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            if (line != "present") continue;
            presence.Confirm();
            Console.WriteLine("PRESENCE");
        }
    }

    private static void Serve(HttpListenerContext context, ResetApi api)
    {
        try
        {
            var reply = Route(context.Request, api);
            var response = context.Response;
            response.StatusCode = reply.Status;
            response.Headers["Cache-Control"] = "no-store";
            response.Headers["X-Content-Type-Options"] = "nosniff";
            if (reply.Status != 204)
            {
                response.ContentType = "application/json; charset=utf-8";
                byte[] bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(reply.Body));
                response.ContentLength64 = bytes.Length;
                response.OutputStream.Write(bytes, 0, bytes.Length);
            }
            response.Close();
        }
        catch (HttpListenerException) { context.Response.Abort(); }
        catch (IOException) { context.Response.Abort(); }
    }

    private static Reply Route(HttpListenerRequest request, ResetApi api)
    {
        if (!IPAddress.IsLoopback(request.RemoteEndPoint.Address) ||
            !IPAddress.IsLoopback(request.LocalEndPoint.Address))
            return Reply.Error(403, "denied");
        string origin = request.Headers["Origin"];
        if (origin != null && origin != Origin) return Reply.Error(403, "denied");
        if (request.RawUrl == Prefix + "notice")
        {
            if (request.HttpMethod != "GET") return Reply.Error(405, "method");
            var notice = new Reply(200);
            notice.Body.Add("status", "pending_school_approval");
            notice.Body.Add("text", "警語草案（待校方核准）：僅限學生本人操作。未經授權使用他人學生證或重設他人密碼，可能須負法律責任。");
            return notice;
        }
        if (request.RawUrl != Prefix + "verify" && request.RawUrl != Prefix + "reset")
            return Reply.Error(404, "unknown_route");
        if (request.HttpMethod != "POST") return Reply.Error(405, "method");
        if (!api.Admit()) return Reply.Error(429, "rate_limited");
        if (!string.Equals((request.ContentType ?? "").Split(';')[0].Trim(), "application/json", StringComparison.OrdinalIgnoreCase))
            return Reply.Error(415, "media_type");
        if (request.ContentLength64 > BodyLimit) return Reply.Error(413, "too_large");

        var buffer = new byte[BodyLimit + 1];
        int length = 0, read;
        while ((read = request.InputStream.Read(buffer, length, buffer.Length - length)) > 0)
        {
            length += read;
            if (length > BodyLimit) return Reply.Error(413, "too_large");
        }
        Dictionary<string,string> values;
        if (!ReadObject(buffer, length, out values)) return Reply.Error(400, "invalid_request");
        return request.RawUrl == Prefix + "verify" ? api.Verify(values) : api.Reset(values);
    }

    private static bool ReadObject(byte[] buffer, int length, out Dictionary<string,string> values)
    {
        values = new Dictionary<string,string>(StringComparer.Ordinal);
        try
        {
            using (var reader = JsonReaderWriterFactory.CreateJsonReader(buffer, 0, length,
                new UTF8Encoding(false, true), new XmlDictionaryReaderQuotas { MaxDepth = 4 }, null))
            {
                var root = XDocument.Load(reader).Root;
                if (root == null || (string)root.Attribute("type") != "object") return false;
                foreach (var field in root.Elements())
                {
                    var key = field.Name.LocalName;
                    if ((string)field.Attribute("type") != "string" || values.ContainsKey(key)) return false;
                    values.Add(key, field.Value);
                }
                return true;
            }
        }
        catch (XmlException) { return false; }
        catch (DecoderFallbackException) { return false; }
    }
}
