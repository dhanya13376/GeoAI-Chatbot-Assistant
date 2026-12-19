
const { getFeatureCount } = require("./gis_services");

async function test() {

    const civic = await getFeatureCount(71);
    const parks = await getFeatureCount(80);
    const religious = await getFeatureCount(84);
    const roads = await getFeatureCount(85);

    console.log("Civic amenities:", civic.count);
    console.log("Parks:", parks.count);
    console.log("Religious sites:", religious.count);
    console.log("Roads:", roads.count);

    const total = civic.count + parks.count
                + religious.count + roads.count;

    console.log("Total features:", total);
}

test();
