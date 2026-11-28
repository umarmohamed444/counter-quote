using CounterQuote.Api.Controllers;
using CounterQuote.Api.Data;
using CounterQuote.Api.Models;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace CounterQuote.Api.Tests;

public class JobsControllerTests : IDisposable
{
    private readonly SqliteConnection _connection = new("Data Source=:memory:");

    public JobsControllerTests()
    {
        _connection.Open();
        using AppDbContext db = CreateDb();
        db.Database.Migrate();
    }

    public void Dispose() => _connection.Dispose();

    private AppDbContext CreateDb() => new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options);

    [Fact]
    public async Task Created_job_can_be_read_back()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job { CustomerName = "Rivera", Material = "Quartz" });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        Assert.Equal("Rivera", job.CustomerName);
        Assert.Equal("Quartz", job.Material);
    }

    [Fact]
    public async Task Updating_a_job_saves_the_changes_and_keeps_its_created_date()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job { CustomerName = "Rivera", Material = "Marble" });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("Marble", job.Material);
        Assert.Equal(new DateTime(2026, 1, 2), job.CreatedDate);
    }

    [Fact]
    public async Task Updating_a_job_saves_its_countertop_design()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job
        {
            CustomerName = "Rivera",
            Material = "Quartz",
            Shape = "u",
            DimensionsJson = "{\"width\":100,\"height\":60,\"leftArmWidth\":24,\"rightArmWidth\":24,\"backDepth\":20}",
            FinishedEdgesJson = "[\"top\",\"inner-back\"]",
        });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("u", job.Shape);
        Assert.Equal("{\"width\":100,\"height\":60,\"leftArmWidth\":24,\"rightArmWidth\":24,\"backDepth\":20}", job.DimensionsJson);
        Assert.Equal("[\"top\",\"inner-back\"]", job.FinishedEdgesJson);
        Assert.Equal(new DateTime(2026, 1, 2), job.CreatedDate);
    }

    [Fact]
    public async Task A_job_created_without_a_design_has_empty_design_fields()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job { CustomerName = "Rivera", Material = "Quartz" });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        Assert.Equal("", job.Shape);
        Assert.Equal("", job.DimensionsJson);
        Assert.Equal("", job.FinishedEdgesJson);
        Assert.Equal("", job.EdgeProfile);
        Assert.Equal("", job.CutoutsJson);
    }

    [Fact]
    public async Task Updating_without_the_design_fields_clears_the_design()
    {
        // PUT replaces the whole job, so a client has to send the design back every time.
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", Shape = "l", DimensionsJson = "{}", FinishedEdgesJson = "[\"top\"]" });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job { CustomerName = "Rivera", Material = "Marble" });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("Marble", job.Material);
        Assert.Equal("", job.Shape);
        Assert.Equal("", job.FinishedEdgesJson);
    }

    [Fact]
    public void A_job_saved_before_the_design_columns_existed_still_loads_after_migrating()
    {
        using SqliteConnection connection = new("Data Source=:memory:");
        connection.Open();
        DbContextOptions<AppDbContext> options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;

        using AppDbContext db = new(options);
        db.GetService<IMigrator>().Migrate("20261124232709_Initial");
        db.Database.ExecuteSqlRaw("INSERT INTO Jobs (CustomerName, Material, CreatedDate) VALUES ('Old job', 'Granite', '2026-01-02 00:00:00')");

        db.Database.Migrate();

        Job job = db.Jobs.Single();
        Assert.Equal("Old job", job.CustomerName);
        Assert.Equal("", job.Shape);
        Assert.Equal("", job.DimensionsJson);
        Assert.Equal("", job.FinishedEdgesJson);
        Assert.Equal("", job.EdgeProfile);
        Assert.Equal("", job.CutoutsJson);
    }

    // ---- Edge profile and cutout persistence tests ----

    [Fact]
    public async Task Updating_a_job_saves_edge_profile_and_cutouts()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        string cutoutsJson = "[{\"id\":\"sink-1\",\"type\":\"sink\",\"width\":30,\"depth\":18,\"x\":12,\"y\":3},{\"id\":\"hob-1\",\"type\":\"hob\",\"width\":28,\"depth\":20,\"x\":60,\"y\":2}]";

        await new JobsController(db).Update(id, new Job
        {
            CustomerName = "Rivera",
            Material = "Quartz",
            Shape = "rectangle",
            DimensionsJson = "{\"width\":96,\"depth\":24}",
            FinishedEdgesJson = "[\"top\"]",
            EdgeProfile = "bevel",
            CutoutsJson = cutoutsJson,
        });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("bevel", job.EdgeProfile);
        Assert.Equal(cutoutsJson, job.CutoutsJson);
    }

    [Fact]
    public async Task Roundtrip_saves_and_reads_bullnose_profile_with_cutouts()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Test", Material = "Marble", CreatedDate = new DateTime(2026, 6, 15) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job
        {
            CustomerName = "Test",
            Material = "Marble",
            Shape = "u",
            DimensionsJson = "{\"width\":100,\"height\":60,\"leftArmWidth\":24,\"rightArmWidth\":24,\"backDepth\":20}",
            FinishedEdgesJson = "[\"top\",\"inner-back\"]",
            EdgeProfile = "bullnose",
            CutoutsJson = "[{\"id\":\"sink-1\",\"type\":\"sink\",\"width\":20,\"depth\":14,\"x\":2,\"y\":22}]",
        });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("bullnose", job.EdgeProfile);
        Assert.Contains("sink-1", job.CutoutsJson);
        Assert.Equal("Test", job.CustomerName);
        Assert.Equal(new DateTime(2026, 6, 15), job.CreatedDate);
    }

    [Fact]
    public async Task Updating_a_job_saves_treated_outside_corners()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Granite", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job
        {
            CustomerName = "Rivera",
            Material = "Granite",
            Shape = "rectangle",
            DimensionsJson = "{\"width\":96,\"depth\":24}",
            FinishedEdgesJson = "[\"top\"]",
            EdgeProfile = "eased",
            CutoutsJson = "[]",
            TreatedOutsideCorners = 2,
        });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal(2, job.TreatedOutsideCorners);
    }

    [Fact]
    public void A_job_saved_before_profile_and_cutout_columns_existed_still_loads()
    {
        using SqliteConnection connection = new("Data Source=:memory:");
        connection.Open();
        DbContextOptions<AppDbContext> options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;

        using AppDbContext db = new(options);
        // Migrate only up to the AddCountertopDesign migration
        db.GetService<IMigrator>().Migrate("20261126075205_AddCountertopDesign");
        db.Database.ExecuteSqlRaw(
            "INSERT INTO Jobs (CustomerName, Material, CreatedDate, Shape, DimensionsJson, FinishedEdgesJson) " +
            "VALUES ('Old design job', 'Granite', '2026-01-02 00:00:00', 'rectangle', {0}, {1})",
            "{\"width\":96,\"depth\":24}",
            "[\"top\"]");

        // Now apply all migrations
        db.Database.Migrate();

        Job job = db.Jobs.Single();
        Assert.Equal("Old design job", job.CustomerName);
        Assert.Equal("rectangle", job.Shape);
        Assert.Equal("{\"width\":96,\"depth\":24}", job.DimensionsJson);
        Assert.Equal("[\"top\"]", job.FinishedEdgesJson);
        Assert.Equal("", job.EdgeProfile);
        Assert.Equal("", job.CutoutsJson);
    }
}
