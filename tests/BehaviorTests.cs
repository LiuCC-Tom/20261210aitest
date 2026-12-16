using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

internal static class BehaviorTests
{
    private sealed class Station
    {
        internal long Seconds;
        internal readonly TestPresence Presence;
        internal readonly TestDirectory Directory = new TestDirectory();
        internal readonly ResetApi Api;

        internal Station()
        {
            Presence = new TestPresence(() => Seconds);
            Api = new ResetApi(Directory, Presence, () => Seconds);
        }

        internal Reply Verify(string a = "TEST-A1", string b = "TEST-B1", string factor = "birthDate", string value = "2000-01-01")
        {
            return Api.Verify(new Dictionary<string,string> { {"cardCodeA", a}, {"cardCodeB", b}, {factor, value} });
        }

        internal Reply Reset(string token, string password)
        {
            return Api.Reset(new Dictionary<string,string> { {"resetToken", token}, {"newPassword", password} });
        }
    }

    private static void Check(bool ok, string label)
    {
        if (!ok) throw new Exception(label);
    }

    private static void Verification()
    {
        var station = new Station();
        Check(station.Verify().Status == 403, "無現場確認");
        station.Presence.Confirm();
        Check(station.Verify(b: "TEST-B2").Status == 403, "跨學生雙碼");
        Check(station.Verify().Status == 403, "失敗也消耗確認");
        station.Presence.Confirm();
        station.Seconds = 30;
        Check(station.Verify().Status == 403, "在場確認逾期");
        station.Presence.Confirm();
        Check(station.Verify(value: "1999-01-01").Status == 403, "錯誤生日");
        station.Presence.Confirm();
        Check(station.Verify().Status == 200, "雙碼及生日");
        station.Presence.Confirm();
        Check(station.Verify("TEST-A2","TEST-B2","ltuCode","TEST-LTU1").Status == 403, "他人 LTU");
        station.Presence.Confirm();
        Check(station.Verify("TEST-A2","TEST-B2","ltuCode","TEST-LTU2").Status == 200, "雙碼及 LTU");
        var both = new Dictionary<string,string> { {"cardCodeA","TEST-A1"}, {"cardCodeB","TEST-B1"}, {"ltuCode","TEST-LTU1"}, {"birthDate","2000-01-01"} };
        Check(station.Api.Verify(both).Status == 400, "因子應擇一");
    }

    private static void Updates()
    {
        const string password = "Synthetic choice 123";
        var station = new Station();
        station.Presence.Confirm();
        string old = station.Verify().Body["resetToken"];
        station.Presence.Confirm();
        string token = station.Verify().Body["resetToken"];
        Check(old != token && station.Reset(old, password).Status == 403, "先前授權作廢");
        Check(station.Reset(token, "short").Status == 400 && !station.Directory.Matches(0, "short"), "拒絕過短密碼");
        var calls = Enumerable.Range(0, 2).Select(i => Task.Run(() => station.Reset(token, password).Status)).ToArray();
        Task.WaitAll(calls);
        Check(calls.Select(c => c.Result).OrderBy(x => x).SequenceEqual(new[] {204,403}), "並行兌換只有一次成功");
        Check(station.Directory.Matches(0,password) && !station.Directory.Matches(1,password), "只改目標學生的密碼");
        station.Presence.Confirm();
        token = station.Verify().Body["resetToken"];
        station.Seconds = 120;
        Check(station.Reset(token, password + "x").Status == 403 && station.Directory.Matches(0,password), "逾時拒絕且保留原密碼");
    }

    private static void Limits()
    {
        var station = new Station();
        for (int i = 0; i < 8; i++) Check(station.Api.Admit(), "時窗內可嘗試");
        Check(!station.Api.Admit(), "第九次應限流");
        station.Seconds = 59;
        Check(!station.Api.Admit(), "時窗內仍受限");
        station.Seconds = 60;
        Check(station.Api.Admit(), "新時窗恢復");
    }

    public static int Main()
    {
        int failed = 0;
        foreach (var scenario in new Action[] {Verification, Updates, Limits})
        {
            try { scenario(); Console.WriteLine("PASS " + scenario.Method.Name); }
            catch (Exception) { failed++; Console.WriteLine("FAIL " + scenario.Method.Name); }
        }
        return failed == 0 ? 0 : 1;
    }
}
