using System.ComponentModel.DataAnnotations;

namespace CounterQuote.Api.Models;

public class Job
{
    public int Id { get; set; }

    [Required]
    public string CustomerName { get; set; } = "";

    public string Material { get; set; } = "";

    public DateTime CreatedDate { get; set; }

    // The countertop drawing. All three stay empty until the first save, and
    // the web app opens an empty design as a default rectangle.

    /// <summary>"rectangle", "l" or "u".</summary>
    public string Shape { get; set; } = "";

    /// <summary>Measurements in inches, as a JSON object, e.g. {"width":96,"depth":24}.</summary>
    public string DimensionsJson { get; set; } = "";

    /// <summary>Ids of the edges chosen for finishing, as a JSON array, e.g. ["top","left"].</summary>
    public string FinishedEdgesJson { get; set; } = "";

    /// <summary>"eased", "bevel" or "bullnose". Empty for jobs saved before profiles existed.</summary>
    public string EdgeProfile { get; set; } = "";

    /// <summary>Sink and hob cutout records as a JSON array. Empty until cutouts are added.</summary>
    public string CutoutsJson { get; set; } = "";

    /// <summary>Number of convex outside corners receiving special treatment.</summary>
    public int TreatedOutsideCorners { get; set; } = 0;
}
