using System;
using System.Collections.Generic;
using System.Linq;

using NUnit.Framework;

using HomeGenie.Automation.Scheduler;

namespace HomeGenie.Tests
{
    [TestFixture]
    public class SchedulerServiceTest
    {
        private SchedulerService _scheduler;
        private DateTime _start;

        [OneTimeSetUp]
        public void OneTimeSetup()
        {
            _scheduler = new SchedulerService(null);
            _start = new DateTime(2022, 01, 01);
        }

        [Test]
        public void BasicCronExpression()
        {
            var expression = "0 * * * *";
            var occurrences = GetOccurrencesForDate(_scheduler, _start, expression);

            DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo(24));
        }

        [Test]
        [TestCase("(30 22 * * *) > (49 22 * * *)", 20)]
        [TestCase("(50 23 * * *) > (9 0 * * *)", 20)]
        [TestCase("(50 23 * * *) > (9 1 * * *)", 80)]
        [TestCase("(0 0 * * *) > (59 23 * * *)", 1440)]
        public void CronExpressionWithSpan(string expression, int expectedOccurrences)
        {
            var occurrences = GetOccurrencesForDate(_scheduler, _start, expression);

            DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo(expectedOccurrences));
        }

        private const string Night = "(20 23 * * *) > (15 3 * * *)";
        private static readonly DateTime Sunday = new(2026, 12, 20, 0, 0, 0, DateTimeKind.Local);

        [TestCase(0, 24, 236)]
        [TestCase(0, 48, 472)]
        [TestCase(1, 1, 60)]
        [TestCase(12, 1, 0)]
        [TestCase(23, 2, 100)]
        public void CronExpressionWithOvernightSpan(int startHour, int hours, int expectedCount)
        {
            var first = Sunday.AddHours(startHour);
            var last = first.AddHours(hours).AddSeconds(-1);
            var occurrences = _scheduler.GetScheduling(first.ToUniversalTime(), last.ToUniversalTime(), Night);

            var expected = Enumerable.Range(0, hours * 60)
                .Select(minute => first.AddMinutes(minute))
                .Where(t => t.TimeOfDay >= new TimeSpan(23, 20, 0) || t.TimeOfDay <= new TimeSpan(3, 15, 0));
            Assert.That(occurrences.Count, Is.EqualTo(expectedCount));
            Assert.That(occurrences, Is.EquivalentTo(expected));
        }

        [TestCase("(59 23 * * *) > (1 0 * * *)", 6)]
        [TestCase("(0 8 * * *) > (15 8 * * *)", 32)]
        [TestCase("(" + Night + ") % (* * * * 0)", 236)]
        [TestCase("(" + Night + ") % (* * * 5,9 *)", 472)]
        public void CronExpressionWithSpanAcrossTwoDays(string expression, int expectedCount)
        {
            var occurrences = _scheduler.GetScheduling(Sunday, Sunday.AddDays(2).AddSeconds(-1), expression);
            Assert.That(occurrences.Count, Is.EqualTo(expectedCount));
            Assert.That(occurrences.Distinct().Count(), Is.EqualTo(expectedCount));
        }

        [Test]
        public void CronExpressionWithOvernightSpanAndTimeFilter()
        {
            // The old range evaluation returned both 01:00 and noon on Monday.
            var expression = "(" + Night + ") ; (0 1,12 * * *)";
            var occurrences = _scheduler.GetScheduling(Sunday, Sunday.AddDays(2).AddSeconds(-1), expression);
            Assert.That(occurrences, Is.EquivalentTo(new[] { Sunday.AddHours(1), Sunday.AddHours(25) }));
        }


        [Test]
        [TestCase("(30 * * * *) ; (* 22,23 * * *)")]
        [TestCase("(30 * * * *) & (* 22,23 * * *)")]
        public void CronExpressionWithAnd(string expression)
        {
            var occurrences = GetOccurrencesForDate(_scheduler, _start, expression);

            DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo(2));
        }

        [Test]
        [TestCase("(30 22 * * *) : (49 22 * * *)")]
        [TestCase("(30 22 * * *) | (49 22 * * *)")]
        public void CronExpressionWithOr(string expression)
        {
            var occurrences = GetOccurrencesForDate(_scheduler, _start, expression);

            DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo(2));
        }

        [Test]
        [TestCase("(30 * * * *) % (* 1-12 * * *)")]
        [TestCase("(30 * * * *) ! (* 1-12 * * *)")]
        public void CronExpressionWithExcept(string expression)
        {
            var occurrences = GetOccurrencesForDate(_scheduler, _start, expression);

            DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo(12));
        }
        
        [Test]
        [TestCase("[ (* * 1-31 11 *) : (* * 1-15 1 *) : (* * * 12 *) ]")]
        public void CronExpressionAcrossYears(string expression)
        {
            var occurrences = _scheduler.GetScheduling(new DateTime(2018, 6, 1), new DateTime(2019, 6, 30), expression);
            //DisplayOccurrences(expression, occurrences);
            Assert.That(occurrences.Count, Is.EqualTo((30+31+15)*1440));
        }

        [TestCase("3/20 * * * *", 0, 72, 0, 3, 23, 43)]
        [TestCase("*/5 8-16 * * 1-5", 1, 108, 8, 0, 16, 55)]
        [TestCase("0 19 * * 0", 0, 1, 19, 0, 19, 0)]
        [TestCase("((20 23 * * *) : (15 3 * * *)) ; (* * * 1,12 0,2)", 0, 2, 3, 15, 23, 20)]
        public void DocumentedCronExamples(string expression, int dayOffset, int count, int firstHour, int firstMinute,
            int lastHour, int lastMinute)
        {
            var day = Sunday.AddDays(dayOffset);
            var hits = _scheduler.GetScheduling(day, day.AddDays(1).AddSeconds(-1), expression);
            Assert.That(hits.Count, Is.EqualTo(count));
            Assert.That(hits.Min(), Is.EqualTo(day.AddHours(firstHour).AddMinutes(firstMinute)));
            Assert.That(hits.Max(), Is.EqualTo(day.AddHours(lastHour).AddMinutes(lastMinute)));
        }

        [TestCase("@SolarTimes.Sunrise", -30)]
        [TestCase("@SolarTimes.SolarNoon", 0)]
        [TestCase("@SolarTimes.Sunset", 30)]
        [TestCase("@SolarTimes.Sunset", 480)]
        [TestCase("@SolarTimes.Sunrise", -600)]
        public void SolarPreviewClipsOnlyTheRequestedWindow(string solar, int offset)
        {
            var expression = solar + (offset == 0 ? "" : offset > 0 ? "+" + offset : offset.ToString());
            var start = Sunday.AddHours(17).AddMinutes(49);
            var end = start.AddDays(5).AddMinutes(-1);
            // Independent full-day lookups also cover offsets crossing midnight.
            var expected = Enumerable.Range(-1, 8).SelectMany(i =>
                GetOccurrencesForDate(_scheduler, Sunday.AddDays(i), solar))
                .Select(hit => hit.AddMinutes(offset))
                .Where(hit => hit >= start && hit <= end).ToList();
            Assert.That(expected.Count, Is.EqualTo(5));
            Assert.That(_scheduler.GetScheduling(start, end, expression), Is.EqualTo(expected));
            Assert.That(_scheduler.GetScheduling(start.ToUniversalTime(), end.ToUniversalTime(), expression),
                Is.EqualTo(expected));
            var minute = expected[0];
            Assert.That(_scheduler.GetScheduling(minute, minute, expression), Is.EqualTo(new[] { minute }));
            Assert.That(_scheduler.GetScheduling(minute.AddMinutes(1), minute.AddHours(1), expression), Is.Empty);
        }

        [Test]
        public void NamedScheduleOffsetsAndExclusions()
        {
            var scheduler = new SchedulerService(null);
            var end = Sunday.AddDays(2).AddSeconds(-1);
            scheduler.AddOrUpdate("Evening", "0 19 * * *");
            scheduler.AddOrUpdate("Holidays.Winter", "* * * * 0");
            var evening = "@Evening+15 % @Holidays.Winter";
            Assert.That(scheduler.GetScheduling(Sunday, end, evening),
                Is.EqualTo(new[] { Sunday.AddDays(1).AddHours(19).AddMinutes(15) }));
            scheduler.Disable("Evening");
            Assert.That(scheduler.GetScheduling(Sunday, end, evening), Is.Empty);
        }

        [Test]
        public void OneTimeScheduleSurvivesXmlRoundTrip()
        {
            var runAt = new DateTime(2026, 12, 25, 7, 30, 0, DateTimeKind.Local);
            var item = new SchedulerItem
            {
                Name = "Test.Once",
                CronExpression = "30 7 25 12 *",
                Data = """{"itemType":4,"from":"2026-12-25","to":"2026-12-25","time":[{"start":"07:30","end":"07:30"}]}""",
                IsEnabled = true
            };
            var serializer = new System.Xml.Serialization.XmlSerializer(typeof(SchedulerItem));
            using var writer = new System.IO.StringWriter();
            serializer.Serialize(writer, item);
            using var reader = new System.IO.StringReader(writer.ToString());
            var saved = (SchedulerItem)serializer.Deserialize(reader);

            Assert.That(SchedulerService.TryGetOneTime(saved.Data, out var localTime), Is.True);
            Assert.That(localTime, Is.EqualTo(runAt));
            Assert.That(saved.CronExpression, Is.EqualTo(item.CronExpression));
            Assert.That(_scheduler.GetScheduling(runAt.Date.AddDays(-1), runAt.Date.AddDays(2).AddSeconds(-1), saved.CronExpression),
                Is.EqualTo(new[] { runAt }));
        }

        private static List<DateTime> GetOccurrencesForDate(SchedulerService scheduler, DateTime date, string expression)
        {
            date = DateTime.SpecifyKind(date, DateTimeKind.Local);
            Console.WriteLine("Date range {0} - {1}", date.Date, date.Date.AddHours(24).AddSeconds(-1));
            return scheduler.GetScheduling(date.Date, date.Date.AddHours(24).AddSeconds(-1), expression);
        }

        private void DisplayOccurrences(string cronExpression, List<DateTime> occurences)
        {
            Console.WriteLine("Cron expression: {0}", cronExpression);
            foreach (var dateTime in occurences)
            {
                Console.WriteLine(dateTime.ToString("yyyy.MM.dd HH:mm:ss"));
            }
        }
    }
}
