using System;
using System.Collections.Generic;
using System.Security.Cryptography;

internal interface IPresenceVerifier
{
    bool Consume();
}

// 只由本機測試站操作員觸發，時間使用單調遞增秒數。
internal sealed class TestPresence : IPresenceVerifier
{
    private readonly Func<long> now;
    private readonly object gate = new object();
    private long expires;

    internal TestPresence(Func<long> now) { this.now = now; }

    internal void Confirm()
    {
        lock (gate) expires = now() + 30;
    }

    public bool Consume()
    {
        lock (gate)
        {
            bool available = now() < expires;
            expires = 0;
            return available;
        }
    }
}

internal sealed class TestDirectory
{
    private sealed class Student
    {
        internal readonly string CardA, CardB, BirthDate, Ltu;
        internal byte[] Salt, Hash;

        internal Student(string a, string b, string date, string ltu)
        {
            CardA = a;
            CardB = b;
            BirthDate = date;
            Ltu = ltu;
        }
    }

    private readonly Student[] students = {
        new Student("TEST-A1", "TEST-B1", "2000-01-01", "TEST-LTU1"),
        new Student("TEST-A2", "TEST-B2", "2000-02-02", "TEST-LTU2")
    };

    internal int Find(string a, string b, string factor, string value)
    {
        return Array.FindIndex(students, s => s.CardA == a && s.CardB == b &&
            (factor == "birthDate" ? s.BirthDate : s.Ltu) == value);
    }

    internal static byte[] RandomBytes(int size)
    {
        byte[] bytes = new byte[size];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
        return bytes;
    }

    private static byte[] Derive(string password, byte[] salt)
    {
        using (var kdf = new Rfc2898DeriveBytes(password, salt, 100000, HashAlgorithmName.SHA256))
            return kdf.GetBytes(32);
    }

    internal void Update(int index, string password)
    {
        var salt = RandomBytes(16);
        var hash = Derive(password, salt);
        students[index].Salt = salt;
        students[index].Hash = hash;
    }

    internal bool Matches(int index, string password)
    {
        Student student = students[index];
        if (student.Hash == null) return false;
        var derived = Derive(password, student.Salt);
        int difference = 0;
        for (int i = 0; i < derived.Length; i++) difference |= derived[i] ^ student.Hash[i];
        return difference == 0;
    }
}

internal sealed class Reply
{
    internal readonly int Status;
    internal readonly Dictionary<string,string> Body = new Dictionary<string,string>();
    internal Reply(int status) { Status = status; }

    internal static Reply Error(int status, string code)
    {
        var reply = new Reply(status);
        reply.Body.Add("error", code);
        return reply;
    }
}

internal sealed class ResetApi
{
    private readonly TestDirectory directory;
    private readonly IPresenceVerifier presence;
    private readonly Func<long> now;
    private readonly object gate = new object();
    private long windowEnd, tokenEnd;
    private int attempts, student;
    private string token;

    internal ResetApi(TestDirectory directory, IPresenceVerifier presence, Func<long> now)
    {
        this.directory = directory;
        this.presence = presence;
        this.now = now;
    }

    internal bool Admit()
    {
        lock (gate)
        {
            long current = now();
            if (current >= windowEnd)
            {
                attempts = 0;
                windowEnd = current + 60;
            }
            if (attempts >= 8) return false;
            attempts++;
            return true;
        }
    }

    internal Reply Verify(Dictionary<string,string> values)
    {
        lock (gate)
        {
            bool confirmed = presence.Consume();
            string a, b, value;
            string factor = values.ContainsKey("birthDate") ? "birthDate" : "ltuCode";
            if (values.Count != 3 || !values.TryGetValue("cardCodeA", out a) ||
                !values.TryGetValue("cardCodeB", out b) || !values.TryGetValue(factor, out value))
                return Reply.Error(400, "invalid_request");

            int match = directory.Find(a, b, factor, value);
            if (!confirmed || match < 0) return Reply.Error(403, "denied");

            token = Convert.ToBase64String(TestDirectory.RandomBytes(32));
            tokenEnd = now() + 120;
            student = match;
            var reply = new Reply(200);
            reply.Body.Add("resetToken", token);
            return reply;
        }
    }

    internal Reply Reset(Dictionary<string,string> values)
    {
        string supplied, password;
        if (values.Count != 2 || !values.TryGetValue("resetToken", out supplied) ||
            !values.TryGetValue("newPassword", out password) || string.IsNullOrWhiteSpace(password) ||
            password.Length < 12 || password.Length > 128)
            return Reply.Error(400, "invalid_request");

        lock (gate)
        {
            if (token == null || token != supplied || now() >= tokenEnd) return Reply.Error(403, "denied");
            token = null;
            directory.Update(student, password);
            return new Reply(204);
        }
    }
}
